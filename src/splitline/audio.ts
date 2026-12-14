/**
 * Sound, all synthesised. The engine is an inline four, firing every 180 degrees of crank: each firing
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
    this.cylK = [1.0, 0.93, 1.06, 0.97]; this.cylT = [1.0, 1.12, 0.9, 1.04];
    this.res = [new Svf(160, 3.2, sr), new Svf(420, 4, sr), new Svf(1050, 3, sr), new Svf(2500, 2.2, sr), new Svf(5200, 2, sr)];
    this.resG = [1.2, 1.0, 0.55, 0.28, 0.08];
    this.intake = new Svf(600, 1.5, sr); this.body = new Svf(90, 1.2, sr); this.hiss = new Svf(3000, 0.8, sr); this.out = new Svf(9000, 0.7, sr);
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
      const q = Math.floor(this.phase * 4), qp = Math.floor(prev * 4);
      if (q !== qp || this.phase < prev) {
        this.cyl = (this.cyl + 1) % 4;
        const k = this.cylK[this.cyl] * (0.92 + Math.random() * 0.16);
        const limCut = this.lim > 0.5 && Math.random() < 0.45 ? 0.1 : 1;
        this.pulse = (0.25 + this.load * 0.95) * k * limCut;
        this.noiseEnv = Math.max(this.noiseEnv, (0.2 + this.load) * k * limCut);
        if (this.back > 0.5 && Math.random() < 0.035 * (this.rpm / 9000)) this.bang = 1.6 + Math.random() * 1.4;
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
      const mech = Math.sin(this.phase * Math.PI * 2 * 32) * 0.018 * (this.rpm / 12000);
      const hiss = this.hiss.bp(nz) * 0.04 * this.thr * (this.rpm / 12000);
      let s = (y * 1.6 + inH + thump + mech + hiss) * (0.35 + 0.65 * Math.min(1, this.rpm / 5000));
      s = Math.tanh(s * 1.4) * 0.8;
      s = this.out.lp(s) * this.on;
      out[i] = s; if (out2) out2[i] = s;
    }
    return true;
  }
}
registerProcessor('splitline-engine', Engine);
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
    // a rumble strip under the tyres: a buzz at the grooves' own rate
    const so = ctx.createOscillator(); so.type = 'sawtooth'; so.frequency.value = 120;
    const sf2 = ctx.createBiquadFilter(); sf2.type = 'lowpass'; sf2.frequency.value = 520;
    const sg = ctx.createGain(); sg.gain.value = 0;
    so.connect(sf2).connect(sg).connect(this.master); so.start();
    this.stripN = { o: so, g: sg };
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
      this.engine = new AudioWorkletNode(ctx, 'splitline-engine', { numberOfInputs: 0, outputChannelCount: [2] });
      this.engine.connect(this.engineGain);
    } catch (e) {
      console.warn('engine worklet unavailable', e);
    }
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

  /** thunder: a crack when close, then a long rolling rumble */
  thunder(loud: number) {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = this.noise; src.start(t, Math.random() * 1.5, 2.9);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(loud > 0.7 ? 2400 : 600, t); lp.frequency.exponentialRampToValueAtTime(90, t + 2.5);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9 * loud, t + 0.05 + (1 - loud) * 0.4);
    g.gain.setTargetAtTime(0.5 * loud, t + 0.4, 0.3); g.gain.setTargetAtTime(0, t + 1.2, 0.7);
    src.connect(lp).connect(g).connect(this.master);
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

  private stripN: { o: OscillatorNode; g: GainNode } | null = null;
  /** the tyres on a rumble strip: how hard 0..1, and the grooves passing a second */
  strip(level: number, hz: number) {
    if (!this.ready || !this.ctx || !this.stripN) return;
    const t = this.ctx.currentTime;
    this.stripN.g.gain.setTargetAtTime(level * 0.22, t, 0.03);
    this.stripN.o.frequency.setTargetAtTime(Math.min(320, Math.max(30, hz)), t, 0.03);
  }

  /** a driver leans on the horn as the bike goes by: it comes at the rider high and falls away low (Doppler) */
  horn(side: number, rel: number, truck: boolean) {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, len = truck ? 1.1 : 0.55 + Math.random() * 0.35;
    const k = Math.min(0.2, rel / 343);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(truck ? 0.3 : 0.2, t + 0.03);
    g.gain.setValueAtTime(truck ? 0.3 : 0.2, t + len * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = truck ? 1100 : 2200;
    const p = ctx.createStereoPanner(); p.pan.setValueAtTime(Math.max(-1, Math.min(1, side * 0.9)), t); p.pan.linearRampToValueAtTime(side * 0.35, t + len);
    for (const f of truck ? [155, 196, 233] : [415 + Math.random() * 40, 520 + Math.random() * 40]) {
      const o = ctx.createOscillator(); o.type = truck ? 'sawtooth' : 'square';
      o.frequency.setValueAtTime(f * (1 + k), t); o.frequency.exponentialRampToValueAtTime(f * (1 - k), t + Math.min(len, 0.5));
      o.connect(lp); o.start(t); o.stop(t + len + 0.05);
    }
    lp.connect(g).connect(p).connect(this.master);
  }

  /** a door mirror torn off: the crack of the housing and its glass */
  smash() {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.start(t, Math.random() * 2, 0.3);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    n.connect(hp).connect(g).connect(this.master);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(240, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.09);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.5, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(og).connect(this.master); o.start(t); o.stop(t + 0.14);
  }

  click(level = 0.3) {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 180;
    const g = ctx.createGain(); g.gain.setValueAtTime(level * 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.06);
  }

  crash() {
    if (!this.ready || !this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const hit = ctx.createBufferSource(); hit.buffer = this.noise; hit.start(t, 0, 1.2);
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.setValueAtTime(3000, t); hf.frequency.exponentialRampToValueAtTime(200, t + 0.6);
    const hg = ctx.createGain(); hg.gain.setValueAtTime(2.2, t); hg.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
    hit.connect(hf).connect(hg).connect(this.master);
    const scr = ctx.createBufferSource(); scr.buffer = this.noise; scr.loop = true; scr.start(t + 0.2); scr.stop(t + 3.6);
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2400; sf.Q.value = 3;
    const sg = ctx.createGain(); sg.gain.setValueAtTime(0.5, t + 0.2); sg.gain.exponentialRampToValueAtTime(0.001, t + 3.5);
    scr.connect(sf).connect(sg).connect(this.master);
    const sub = ctx.createOscillator(); sub.frequency.setValueAtTime(70, t); sub.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    const ug = ctx.createGain(); ug.gain.setValueAtTime(1.4, t); ug.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    sub.connect(ug).connect(this.master); sub.start(t); sub.stop(t + 0.5);
  }

  suspend() { this.ctx?.suspend(); }
  resume() { this.ctx?.resume(); }
}
