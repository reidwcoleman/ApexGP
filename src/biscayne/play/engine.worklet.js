/** Engines, worked out stroke by stroke. Every time a cylinder fires a puff of gas goes into the pipe of its bank; the pipes ring (they are delay lines with an open end that throws
 *  the puff back upside down), the silencer lets more through the harder the engine works, the intake breathes, gears and turbos sing. The order in which the two banks get their
 *  puffs is what makes a flat V8 howl, a cross-plane V8 burble and a V12 scream. Plain JavaScript without imports: it is loaded as text into the audio thread, and by tools/biscayne/audio/engine.mjs */
const ENGINES = {
  // cyl, which bank fires (one letter per firing), pipe lengths in seconds there and back, how much comes back, formants [Hz, Q, gain], how dirty, how loud the intake, gear whine, turbo
  v12: { bank: 'LRLRLRLRLRLR', pipe: [.0058, .0061], back: .50, tail: .00135, form: [[330, 1.1, .5], [860, 1.4, .95], [1750, 1.5, 1.35], [3300, 1.6, 1.15]], rasp: .13, body: .5, intake: [620, 1.0], whine: .020, turbo: 0, open: 1.15, idle: .035, crack: 1, lift: 1.3 },
  v8tt: { bank: 'LRLRLRLR', pipe: [.0074, .0079], back: .46, tail: .0019, form: [[190, 1.0, .75], [520, 1.3, .9], [1180, 1.5, .85], [2500, 1.6, .6]], rasp: .22, body: .8, intake: [420, .6], whine: .016, turbo: 1, open: .82, idle: .05, crack: 1.25, lift: .5 },
  v8: { bank: 'LRRLRLLR', pipe: [.0102, .0110], back: .52, tail: .0026, form: [[95, .9, 1.0], [240, 1.1, 1.0], [560, 1.3, .75], [1500, 1.5, .45]], rasp: .24, body: 1.3, intake: [310, .5], whine: .006, turbo: .15, open: .72, idle: .10, crack: .9, lift: 0 },
  // everybody else's
  i4: { bank: 'LLLL', pipe: [.0090, .0090], back: .45, tail: .0024, form: [[130, 1, .9], [310, 1.2, .8], [760, 1.4, .35], [1700, 1.5, .12]], rasp: .5, body: .7, intake: [260, .4], whine: .004, turbo: 0, open: .35, idle: .06, crack: 0, lift: .2 },
  v6: { bank: 'LRLRLR', pipe: [.0092, .0098], back: .45, tail: .0024, form: [[120, 1, 1], [280, 1.2, .8], [640, 1.4, .3], [1500, 1.5, .1]], rasp: .4, body: .9, intake: [260, .4], whine: .003, turbo: 0, open: .35, idle: .05, crack: 0, lift: .2 },
  diesel: { bank: 'LLLLLL', pipe: [.0120, .0120], back: .5, tail: .0034, form: [[80, 1, 1.3], [190, 1.2, .9], [900, 2.0, .5], [2300, 2.4, .35]], rasp: 1.1, body: 1.4, intake: [180, .5], whine: .003, turbo: .4, open: .5, idle: .12, crack: 0, lift: .2 },
  bike: { bank: 'LL', pipe: [.0050, .0050], back: .4, tail: .0014, form: [[180, 1, .8], [420, 1.2, .9], [1100, 1.4, .6], [2400, 1.6, .3]], rasp: .6, body: .7, intake: [420, .6], whine: .004, turbo: 0, open: .8, idle: .1, crack: 0, lift: .3 },
};
class Bp { constructor(f, q, sr) { const g = Math.tan(Math.PI * Math.min(f, sr * .45) / sr), k = 1 / q; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; this.p = 0; this.q = 0; this.k = k; } run(x) { const v3 = x - this.q, v1 = this.a1 * this.p + this.a2 * v3, v2 = this.q + this.a2 * this.p + this.a3 * v3; this.p = 2 * v1 - this.p; this.q = 2 * v2 - this.q; return v1 * this.k; } }
class EngineVoice {
  constructor(sr, name) { this.sr = sr; this.set(name); this.rpm = 900; this.load = 0; this.thr = 0; this.cut = 0; this.pops = 0; this.boost = 0; this.gear = 0; this.inside = 0; this.on = 0; this.want = { rpm: 900, load: 0, thr: 0, cut: 0, pops: 0, boost: 0, gear: 0, inside: 0, on: 0, lim: 0 }; this.phase = 0; this.t = 0; this.w = 0; this.tw = 0; this.seed = 12345; }
  set(name) { const c = this.c = ENGINES[name] || ENGINES.v8, sr = this.sr; this.name = name; this.n = c.bank.length; this.banks = [0, 1].map((b) => ({ line: new Float32Array(2048), i: 0, d: Math.round(c.pipe[b] * sr), d2: Math.round(c.tail * sr * (1 + b * .06)), lp: 0, lp2: 0, dc: 0, dx: 0, out: 0, f: c.form.map(([f, q]) => new Bp(f * (1 + b * .035), q, sr)), pu: [], bang: 0, bn: 0 })); this.inF = new Bp(c.intake[0], 1.6, sr); this.inF2 = new Bp(c.intake[0] * 2.7, 2, sr); this.hum = new Bp(70, 1.1, sr); this.tn = new Bp(5200, 3, sr); this.amps = [...c.bank].map((_, i) => 1 + (((i * 7919) % 13) / 13 - .5) * .16); this.last = -1; }
  rnd() { this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff; return this.seed / 0x3fffffff - 1; }
  run(L, R, n) {
    const { c, sr, want: w } = this, k = 1 - Math.exp(-1 / (sr * .011)), k2 = 1 - Math.exp(-1 / (sr * .03)), N = this.n;
    for (let i = 0; i < n; i++) {
      this.rpm += (w.rpm - this.rpm) * k; this.load += (w.load - this.load) * k; this.thr += (w.thr - this.thr) * k; this.cut += (w.cut - this.cut) * k * 2.5; this.pops += (w.pops - this.pops) * k2; this.boost += (w.boost - this.boost) * k2; this.gear += (w.gear - this.gear) * k2; this.inside += (w.inside - this.inside) * k2; this.on += (w.on - this.on) * k2 * .5;
      if (this.on < .0005 && !w.on) { L[i] = R[i] = 0; continue; }
      const rev = this.rpm, slow = Math.max(0, 1 - rev / 2600), cyc = rev / 120 / sr; this.phase += cyc * (1 + slow * c.idle * .5 * Math.sin(this.t * 23)); if (this.phase >= 1) this.phase -= 1; this.t += 1 / sr;
      const f = Math.floor(this.phase * N); if (f !== this.last) { this.last = f; const b = this.banks[c.bank[f] === 'L' ? 0 : 1], miss = (w.lim && (f * 7 + (this.t * 50 | 0)) % 3 !== 0 ? .06 : 1) * (1 - this.cut * .93), a = (.26 + .74 * this.load) * miss * this.amps[f] * (1 + this.rnd() * (.035 + slow * c.idle * 2.2)); if (b.pu.length > 7) b.pu.shift(); b.pu.push({ x: 0, a }); if (this.pops > .02 && this.rnd() * .5 + .5 < this.pops * .16 * c.crack) { b.bang = (.9 + Math.abs(this.rnd()) * 1.9) * c.crack; b.bn = 1; } }
      // how fast a puff goes by: tied to the crank, but never quicker than gas can leave a valve
      const dx = Math.min(cyc * 720 / 15, 1 / (sr * .00012)), open = Math.min(1, .16 + this.load * .62 * c.open + rev / 8500 * .34), nz = this.rnd(); let l = 0, r = 0, puffs = 0;
      for (let s = 0; s < 2; s++) {
        const b = this.banks[s]; let x = 0; const P = b.pu; for (let j = P.length - 1; j >= 0; j--) { const p = P[j]; p.x += dx; if (p.x > 14) { P.splice(j, 1); continue; } x += p.a * (p.x * Math.exp(1 - p.x) + (p.x > 3 ? .2 * Math.sin((p.x - 3) / 11 * 3.1416) : 0)); } puffs += x; x += nz * x * c.rasp * (.5 + this.load);
        if (b.bang > .02) { x += b.bang * (.55 * nz + .75) * b.bn; b.bang *= 1 - 1 / (sr * .0042); b.bn *= 1 - 1 / (sr * .03); }
        const M = 2047, D = b.line, back = D[(b.i - b.d) & M], b2 = D[(b.i - b.d2) & M]; b.lp += (back - b.lp) * .42; let y = x - b.lp * c.back - b2 * .26; D[b.i & M] = y; b.i++; b.dc += (y - b.dc) * .0009; y -= b.dc; // steeper and dirtier the more goes through
        const rise = y - b.dx; b.dx = y; y += rise * open * open * 2.2; const dr = .55 + open * 1.7; y = Math.tanh(y * dr + .12 * open) / Math.sqrt(dr); let v = y * c.body * .42; for (let q = 0; q < b.f.length; q++) v += b.f[q].run(y) * c.form[q][2] * (q > 1 ? open * (q > 2 ? open : 1) * 1.5 : 1); b.lp2 += (v - b.lp2) * Math.min(1, .06 + open * open * .9); if (s) r += b.lp2; else l += b.lp2;
      }
      const mid = (l + r) * .5, sd = (l - r) * .5; let e = mid; const bass = this.hum.run(puffs) * .5 * c.body, br = this.inF.run(puffs * (.35 + .65 * nz * nz)) + this.inF2.run(puffs) * .6, intake = br * this.thr * c.intake[1] * (.35 + rev / 8500);
      // inside the car: less pipe, more engine, gears
      const ins = this.inside; e = e * (1 - .42 * ins) + bass * (.5 + .6 * ins) + intake * (.30 + .95 * ins); this.w += this.gear * 6.2832 / sr; if (this.w > 6.2832) this.w -= 6.2832; const g = Math.min(1, this.gear / 900); e += (Math.sin(this.w) + .4 * Math.sin(this.w * 2.01 + 1)) * c.whine * g * (.35 + ins) * (.5 + this.load * .5);
      if (c.turbo) { this.tw += (1900 + this.boost * 6100 + rev * .12) * 6.2832 / sr; if (this.tw > 6.2832) this.tw -= 6.2832; e += c.turbo * this.boost * this.boost * (Math.sin(this.tw) * .011 + this.tn.run(nz) * .05) * (.6 + ins * .6); }
      const vol = this.on * (.62 + .38 * Math.min(1, rev / 6500)) * (.62 + slow * c.lift); e = Math.tanh(e * 1.15) * vol; const st = sd * vol * .55 * (1 - ins * .4); L[i] = e + st; R[i] = e - st;
    }
  }
}
if (typeof registerProcessor === 'function') registerProcessor('biscayne-engine', class extends AudioWorkletProcessor { constructor(o) { super(); this.v = new EngineVoice(sampleRate, (o.processorOptions || {}).name || 'v12'); this.port.onmessage = (e) => { const d = e.data; if (d.name && d.name !== this.v.name) this.v.set(d.name); Object.assign(this.v.want, d); }; } process(_, out) { const o = out[0]; this.v.run(o[0], o[1] || o[0], o[0].length); return true; } });
else globalThis.BiscayneEngine = { EngineVoice, ENGINES };
