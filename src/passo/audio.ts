/**
 * Sound, all synthesised (grown from Splitline's). The engine is a flat six, firing every 120 degrees of crank: each firing
 * is a pressure pulse rung through the exhaust's resonances (so the harmonics of the firing rate are
 * shaped by fixed formants, the way a real pipe is), with turbulence noise riding on load, the intake's
 * howl, the cam drive's whine, crackle on the overrun and the limiter's stutter. Around it: wind roar and
 * helmet buffeting that grow with the square of speed, tyre roar, and a whoosh for every car passed,
 * panned to the side it went by.
 */

const WORKLET = /* js */ `
class Svf { constructor(f, q, sr) { this.set(f, q, sr); this.ic1 = 0; this.ic2 = 0; }
  set(f, q, sr) { const g = Math.tan(Math.PI * Math.min(f, sr * 0.45) / sr); this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  bp(x) { const v3 = x - this.ic2; const v1 = this.a1 * this.ic1 + this.a2 * v3; const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3; this.ic1 = 2 * v1 - this.ic1; this.ic2 = 2 * v2 - this.ic2; return v1; }
  lp(x) { const v3 = x - this.ic2; const v1 = this.a1 * this.ic1 + this.a2 * v3; const v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3; this.ic1 = 2 * v1 - this.ic1; this.ic2 = 2 * v2 - this.ic2; return v2; }
}
class Engine extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate;
    this.sr = sr; this.phase = 0; this.rpm = 1200; this.tRpm = 1200; this.load = 0; this.tLoad = 0; this.thr = 0; this.tThr = 0;
    this.back = 0; this.lim = 0; this.cut = 0; this.on = 0; this.tOn = 0; this.pulse = 0; this.noiseEnv = 0; this.bang = 0; this.cyl = 0;
    this.cylK = [1.0, 0.82, 1.04, 0.9, 1.08, 0.86]; this.cylT = [1.0, 1.14, 0.92, 1.06, 0.9, 1.1];
    this.res = [new Svf(118, 3.0, sr), new Svf(290, 3.6, sr), new Svf(720, 2.8, sr), new Svf(1750, 2.2, sr), new Svf(3900, 2, sr)];
    this.resG = [1.35, 1.1, 0.62, 0.30, 0.07];
    this.intake = new Svf(600, 1.5, sr); this.body = new Svf(62, 1.2, sr); this.hiss = new Svf(3000, 0.8, sr); this.out = new Svf(9000, 0.7, sr);
    this.port.onmessage = (e) => { const d = e.data; this.tRpm = d.rpm; this.tLoad = d.load; this.tThr = d.thr; this.back = d.back; this.lim = d.lim; this.cut = d.cut; this.tOn = d.on; };
  }
  process(_, outputs) {
    const out = outputs[0][0]; const out2 = outputs[0][1];
    const sr = this.sr; const n = out.length;
    for (let i = 0; i < n; i++) {
      this.rpm += (this.tRpm - this.rpm) * 0.0016;
      this.load += (this.tLoad * (1 - this.cut * 0.85) - this.load) * 0.004;
      this.thr += (this.tThr - this.thr) * 0.004;
      this.on += (this.tOn - this.on) * 0.0005;
      const cycHz = this.rpm / 60 / 2; // one 4-stroke cycle = 2 revolutions
      const prev = this.phase;
      this.phase += cycHz / sr;
      if (this.phase >= 1) this.phase -= 1;
      // firing events at quarter-cycles (with a little per-cylinder timing scatter)
      const q = Math.floor(this.phase * 6), qp = Math.floor(prev * 6);
      if (q !== qp || this.phase < prev) {
        this.cyl = (this.cyl + 1) % 6;
        const k = this.cylK[this.cyl] * (0.92 + Math.random() * 0.16);
        const limCut = this.lim > 0.5 && Math.random() < 0.45 ? 0.1 : 1;
        this.pulse = (0.25 + this.load * 0.95) * k * limCut;
        this.noiseEnv = Math.max(this.noiseEnv, (0.2 + this.load) * k * limCut);
        if (this.back > 0.5 && Math.random() < 0.035 * (this.rpm / 6500)) this.bang = 1.6 + Math.random() * 1.4;
      }
      const x = this.pulse; this.pulse *= Math.exp(-1 / (0.00035 * sr) * this.cylT[this.cyl]);
      const nz = (Math.random() * 2 - 1);
      const turb = nz * this.noiseEnv * 0.5; this.noiseEnv *= Math.exp(-1 / (0.0016 * sr));
      const bang = this.bang > 0.01 ? (nz * 0.6 + 0.4) * this.bang : 0; this.bang *= Math.exp(-1 / (0.006 * sr));
      const ex = x + turb + bang;
      let y = 0;
      for (let r = 0; r < 5; r++) y += this.res[r].bp(ex) * this.resG[r];
      // the intake howl: firing-rate harmonics through a wide band rising with load
      const inH = this.intake.bp(x * (0.3 + this.thr)) * 0.6;
      const thump = this.body.lp(x) * 1.4;
      const mech = Math.sin(this.phase * Math.PI * 2 * 32) * 0.018 * (this.rpm / 8000);
      const hiss = this.hiss.bp(nz) * 0.04 * this.thr * (this.rpm / 8000);
      let s = (y * 1.6 + inH + thump + mech + hiss) * (0.35 + 0.65 * Math.min(1, this.rpm / 3600));
      s = Math.tanh(s * 1.4) * 0.8;
      s = this.out.lp(s) * this.on;
      out[i] = s; if (out2) out2[i] = s;
    }
    return true;
  }
}
registerProcessor('passo-engine', Engine);
`;

export class Sound {
  ctx: AudioContext | null = null;
  master!: GainNode;
  private engine: AudioWorkletNode | null = null;
  private engineGain!: GainNode;
  private wind!: { g: GainNode; f: BiquadFilterNode; buffet: GainNode; bf: BiquadFilterNode };
  private tyre!: { g: GainNode; f: BiquadFilterNode };
  private noise!: AudioBuffer;
  private rain!: { g: GainNode; patter: GainNode };
  private ready = false;
  volume = 0.8;

  async start() {
    if (this.ctx) { if (this.ctx.state !== 'running') await this.ctx.resume(); return; }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    this.master.connect(comp).connect(ctx.destination);
    // noise
    const len = ctx.sampleRate * 3;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = (b + 0.02 * w) / 1.02; d[i] = b * 3.5 + w * 0.15; }
    const loop = () => { const s = ctx.createBufferSource(); s.buffer = this.noise; s.loop = true; s.loopStart = Math.random(); s.start(0, Math.random() * 2); return s; };
    // wind: roar + a buffeting band that wobbles
    const wg = ctx.createGain(); wg.gain.value = 0;
    const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 800; wf.Q.value = 0.5;
    loop().connect(wf).connect(wg).connect(this.master);
    const bg = ctx.createGain(); bg.gain.value = 0;
    const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 120; bf.Q.value = 0.9;
    loop().connect(bf).connect(bg).connect(this.master);
    this.wind = { g: wg, f: wf, buffet: bg, bf };
    const tg = ctx.createGain(); tg.gain.value = 0;
    const tf = ctx.createBiquadFilter(); tf.type = 'bandpass'; tf.frequency.value = 380; tf.Q.value = 0.7;
    loop().connect(tf).connect(tg).connect(this.master);
    this.tyre = { g: tg, f: tf };
    // rain: a hiss off the road and the patter on the helmet shell
    const rg = ctx.createGain(); rg.gain.value = 0;
    const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 2500;
    loop().connect(rf).connect(rg).connect(this.master);
    const pg = ctx.createGain(); pg.gain.value = 0;
    const pf = ctx.createBiquadFilter(); pf.type = 'bandpass'; pf.frequency.value = 5200; pf.Q.value = 1.4;
    loop().connect(pf).connect(pg).connect(this.master);
    this.rain = { g: rg, patter: pg };
    // engine
    this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.9;
    const eq = ctx.createBiquadFilter(); eq.type = 'peaking'; eq.frequency.value = 2400; eq.gain.value = -3; eq.Q.value = 0.8;
    this.engineGain.connect(eq).connect(this.master);
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      this.engine = new AudioWorkletNode(ctx, 'passo-engine', { numberOfInputs: 0, outputChannelCount: [2] });
      this.engine.connect(this.engineGain);
    } catch (e) {
      console.warn('engine worklet unavailable', e);
    }
    const band = (fr: number, q: number) => { const g = ctx.createGain(); g.gain.value = 0; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q; loop().connect(f).connect(g).connect(this.master); return { g, f }; }; this.skidN = band(900, 3.2); this.skid2 = band(1500, 13); this.scrubN = band(320, 1.1); { const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter(); o.type = 'square'; o.frequency.value = 40; g.gain.value = 0; lp.type = 'lowpass'; lp.frequency.value = 260; o.connect(lp).connect(g).connect(this.master); o.start(); this.ribs = g; this.ribF = o; } this.rubN = band(2200, 1.6);
    try { const n = new AudioWorkletNode(ctx, 'passo-engine', { numberOfInputs: 0, outputChannelCount: [2] }), g = ctx.createGain(), p = ctx.createStereoPanner(), f = ctx.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; n.connect(f).connect(g).connect(p).connect(this.master); this.other = { n, g, p, f }; } catch { /* no worklet: rivals run silent */ }
    this.ready = true;
    if (ctx.state !== 'running') await ctx.resume();
  }

  setVolume(v: number) { this.volume = v; if (this.master) this.master.gain.value = v; }

  private last = 0;
  update(o: { rpm: number; load: number; thr: number; back: number; lim: number; cut: number; on: number; v: number; lean: number; offroad: number; muffle: number }) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engine && t - this.last > 1 / 90) {
      this.last = t;
      this.engine.port.postMessage({ rpm: o.rpm, load: o.load, thr: o.thr, back: o.back, lim: o.lim, cut: o.cut, on: o.on });
    }
    const vk = o.v / 80;
    const windL = Math.min(1.4, Math.pow(vk, 2.1)) * 0.55;
    this.wind.g.gain.setTargetAtTime(windL * (1 - o.muffle * 0.7), t, 0.08);
    this.wind.f.frequency.setTargetAtTime(500 + vk * 2600, t, 0.1);
    this.wind.buffet.gain.setTargetAtTime(Math.min(1, Math.pow(vk, 2)) * 0.4 * (0.6 + 0.4 * Math.sin(t * 7.1) * Math.sin(t * 2.3)), t, 0.05);
    this.wind.bf.frequency.setTargetAtTime(90 + 60 * Math.sin(t * 1.7), t, 0.1);
    this.tyre.g.gain.setTargetAtTime(Math.min(1, o.v / 40) * 0.07 * (1 + o.offroad * 4), t, 0.08);
    this.tyre.f.frequency.setTargetAtTime(300 + o.v * 4 + o.offroad * 400, t, 0.1);
    // the wind masks the engine at speed, as it does in a helmet
    this.engineGain.gain.setTargetAtTime(0.95 / (1 + windL * 0.9) * (1 - o.muffle * 0.6), t, 0.1);
  }

  /** the weather's sound: rain 0..1, wetness 0..1 (tyres hiss), gust 0..1 */
  weather(rain: number, wet: number, gust: number, v: number) {
    if (!this.ready || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.rain.g.gain.setTargetAtTime(rain * 0.16 + wet * Math.min(1, v / 30) * 0.1, t, 0.3);
    this.rain.patter.gain.setTargetAtTime(rain * 0.09 * (0.6 + 0.4 * Math.random()), t, 0.02);
    this.wind.buffet.gain.setTargetAtTime(gust * 0.5 + Math.min(1, Math.pow(v / 80, 2)) * 0.4 * (0.6 + 0.4 * Math.sin(t * 7.1) * Math.sin(t * 2.3)), t, 0.08);
  }

  /** a car going by: side -1 left / +1 right, closeness 0..1, relative speed m/s */
  whoosh(side: number, close: number, rel: number) {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noise; s.start(t, Math.random() * 2, 1.4);
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.8;
    const top = 900 + rel * 18;
    f.frequency.setValueAtTime(top, t); f.frequency.exponentialRampToValueAtTime(Math.max(120, top * 0.35), t + 0.6);
    const g = ctx.createGain();
    const a = 0.25 + close * 0.9;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, side * 0.85));
    s.connect(f).connect(g).connect(p).connect(this.master);
  }

  private skidN: { g: GainNode; f: BiquadFilterNode } | null = null; private skid2: { g: GainNode; f: BiquadFilterNode } | null = null; private scrubN: { g: GainNode; f: BiquadFilterNode } | null = null; private ribs: GainNode | null = null; private ribF: OscillatorNode | null = null; private rubN: { g: GainNode; f: BiquadFilterNode } | null = null; private other: { n: AudioWorkletNode; g: GainNode; p: StereoPannerNode; f: BiquadFilterNode } | null = null;
  /** tyres: how hard they are working (0..1: the low scrub that comes before the limit), how far past it (0..1: the cry), how wet; steel on steel along a rail 0..1; a kerb's ribs 0..1 */
  slide(work: number, cry: number, wet: number, rub: number, v: number, kerb = 0) { if (!this.ready || !this.ctx) return; const t = this.ctx.currentTime, dry = 1 - Math.min(1, wet * 1.4), w = 1 + .05 * Math.sin(t * 31) + .04 * Math.sin(t * 47.3);
    this.scrubN!.g.gain.setTargetAtTime(work * work * (.10 + .16 * dry), t, .05); this.scrubN!.f.frequency.setTargetAtTime(250 + v * 5 + work * 130, t, .06);
    this.skidN!.g.gain.setTargetAtTime(cry * (dry > .4 ? .34 : .20), t, .04); this.skidN!.f.frequency.setTargetAtTime(dry > .4 ? (650 + v * 3 + cry * 230) * w : 1500 + v * 12, t, .03); this.skidN!.f.Q.setTargetAtTime(dry > .4 ? 11 : 1.8, t, .1); this.skid2!.g.gain.setTargetAtTime(cry * dry * .20, t, .04); this.skid2!.f.frequency.setTargetAtTime((1340 + v * 6 + cry * 420) * w, t, .03);
    this.ribs!.gain.setTargetAtTime(kerb * .30, t, .02); this.ribF!.frequency.setTargetAtTime(Math.max(18, v / .7), t, .03); this.rubN!.g.gain.setTargetAtTime(rub * .42, t, .03); this.rubN!.f.frequency.setTargetAtTime(1500 + v * 30, t, .05); }
  /** the nearest other car: its revs, how far, which side (-1..1) */
  rival(rpm: number, load: number, dist: number, side: number) { if (!this.ready || !this.ctx || !this.other) return; const t = this.ctx.currentTime, g = dist > 90 ? 0 : .62 / (1 + dist * dist * .012); this.other.g.gain.setTargetAtTime(g, t, .08); this.other.p.pan.setTargetAtTime(Math.max(-.85, Math.min(.85, side)), t, .08); this.other.f.frequency.setTargetAtTime(900 + 9000 / (1 + dist * .12), t, .1); this.other.n.port.postMessage({ rpm, load, thr: load, back: 0, lim: 0, cut: 0, on: g > .01 ? 1 : 0 }); }
  /** a crash: the thump, the crunch of folding metal in several short tears, glass coming down after it */
  crash(k: number, what: string, glass: boolean) { if (!this.ready || !this.ctx || k < .03) return; this.hit(k * (what === 'tyre' ? .5 : 1)); const c = this.ctx, t = c.currentTime; if (what !== 'tyre' && what !== 'sign' && what !== 'twig') for (let i = 0; i < 2 + k * 5; i++) { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), a = t + .01 + i * (.018 + Math.random() * .035); n.buffer = this.noise; n.playbackRate.value = .7 + Math.random() * .8; n.start(a, Math.random() * 2, .09); f.type = 'bandpass'; f.frequency.value = 420 + Math.random() * 1500; f.Q.value = 2.4; g.gain.setValueAtTime(k * (.9 - i * .08), a); g.gain.exponentialRampToValueAtTime(.001, a + .05 + Math.random() * .05); n.connect(f).connect(g).connect(this.master); }
    if (glass) for (let i = 0; i < 9 + k * 14; i++) { const o = c.createOscillator(), g = c.createGain(), a = t + .03 + Math.random() ** 1.6 * .75; o.type = 'triangle'; o.frequency.value = 2600 + Math.random() * 5200; g.gain.setValueAtTime(.0001, a); g.gain.exponentialRampToValueAtTime(.05 * (.4 + k), a + .002); g.gain.exponentialRampToValueAtTime(.0002, a + .03 + Math.random() * .07); o.connect(g).connect(this.master); o.start(a); o.stop(a + .12); } }
  hit(k: number) { if (!this.ready || !this.ctx) return; const c = this.ctx, t = c.currentTime, n = c.createBufferSource(); n.buffer = this.noise; n.start(t, Math.random() * 2, .5); const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(700 + k * 2600, t); f.frequency.exponentialRampToValueAtTime(130, t + .3); const g = c.createGain(); g.gain.setValueAtTime(.3 + k * 1.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .35 + k * .2); n.connect(f).connect(g).connect(this.master); const o = c.createOscillator(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + .18); const q = c.createGain(); q.gain.setValueAtTime(.35 + k * .7, t); q.gain.exponentialRampToValueAtTime(.001, t + .24); o.connect(q).connect(this.master); o.start(t); o.stop(t + .26); }
  tone(f: number, len = .16, vol = .16) { if (!this.ready || !this.ctx) return; const c = this.ctx, t = c.currentTime; const g = c.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len); for (const [m, a] of [[1, 1], [2, .3], [3.01, .1]]) { const o = c.createOscillator(); o.frequency.value = f * m; const h = c.createGain(); h.gain.value = a; o.connect(h).connect(g); o.start(t); o.stop(t + len + .02); } g.connect(this.master); }

  /** the lever dropping into its gate: a dull knock and a small ring of metal */
  gear() { if (!this.ready || !this.ctx) return; const c = this.ctx, t = c.currentTime; const n = c.createBufferSource(); n.buffer = this.noise; n.start(t, Math.random() * 2, .12); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2; const g = c.createGain(); g.gain.setValueAtTime(.55, t); g.gain.exponentialRampToValueAtTime(.001, t + .07); n.connect(f).connect(g).connect(this.master); for (const [fr, a, d] of [[128, .30, .08], [2350, .035, .11], [3720, .02, .07]]) { const o = c.createOscillator(), q = c.createGain(); o.frequency.value = fr; q.gain.setValueAtTime(a, t); q.gain.exponentialRampToValueAtTime(.0005, t + d); o.connect(q).connect(this.master); o.start(t); o.stop(t + d + .02); } }

  click(level = 0.3) {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 180;
    const g = ctx.createGain(); g.gain.setValueAtTime(level * 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.06);
  }

  suspend() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }
}
