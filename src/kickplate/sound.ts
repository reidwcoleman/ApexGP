import type { GunId } from './arms.ts';
import type { V3 } from './panels.ts';

/** Every sound in Kickplate is made here, out of noise and a few tones: nothing is played from a file. The ones heard all
 *  the time are drawn a few times beforehand and played back: making a shot afresh is twenty small machines, playing one is one. */
export class Sound {
  private c: AudioContext | null = null;
  private out!: GainNode; private room!: ConvolverNode; private noise!: AudioBuffer;
  private ear: V3 = { x: 0, y: 0, z: 0 }; private yaw = 0;
  /** is there a clear line between two points? what is behind a wall is dulled */
  clear: (a: V3, b: V3) => boolean = () => true;
  volume = 0.8;
  private n = 0;
  private readonly ready = new Map<string, AudioBuffer[]>();
  private readonly making = new Set<string>();
  /** a small machine: a shorter echo */
  small = false;

  start() {
    if (this.c) return void this.c.resume();
    const c = (this.c = new AudioContext());
    const lim = c.createDynamicsCompressor();
    Object.assign(lim.threshold, { value: -12 }); lim.ratio.value = 9; lim.attack.value = 0.002; lim.release.value = 0.16;
    this.out = c.createGain();
    this.out.gain.value = this.volume;
    this.out.connect(lim).connect(c.destination);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(this.small ? 1 : 2, c.sampleRate * (this.small ? 0.35 : 0.9), c.sampleRate);
    for (let k = 0; k < ir.numberOfChannels; k++) { const a = ir.getChannelData(k); for (let i = 0; i < a.length; i++) { const t = i / c.sampleRate; a[i] = (Math.random() * 2 - 1) * Math.exp(-t * 8.5) * (t < 0.006 ? 0 : 1) + ([0.011, 0.019, 0.031].some((e) => Math.abs(t - e - k * 0.002) < 3e-5) ? 1.6 : 0); } }
    this.room = c.createConvolver();
    this.room.buffer = ir;
    this.room.connect(this.out);
    // the air of the place: a low hush
    const hush = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    hush.buffer = this.noise; hush.loop = true; f.type = 'lowpass'; f.frequency.value = 240; g.gain.value = 0.02;
    hush.connect(f).connect(g).connect(this.out);
    hush.start();
    for (const g of ['carbine', 'smg', 'shotgun', 'dmr', 'pistol'] as const) for (const near of [true, false]) this.make(`shot:${g}:${near}`, 0.62, (o) => this.drawShot(o, g, near));
    for (const m of ['metal', 'wood', 'plaster', 'stone']) this.make('hit:' + m, 0.28, (o) => this.drawHit(o, m));
    for (const m of ['wood', 'stone', 'cloth'] as const) this.make('step:' + m, 0.3, (o) => this.drawStep(o, m));
    this.make('crumble:0', 0.7, (o) => this.drawCrumble(o, 0.1)); this.make('crumble:1', 1.7, (o) => this.drawCrumble(o, 1));
    this.make('bang', 1.4, (o) => this.drawBang(o)); this.make('whip', 0.06, (o) => this.hiss(o, 0, 0.035, 1.1, 'highpass', 5200)); this.make('crash', 0.4, (o) => this.drawCrash(o)); this.make('glass', 0.8, (o) => this.drawGlass(o)); this.make('grind', 0.23, (o) => this.drawGrind(o));
  }
  /** draw a sound three times over, off to one side, to be played from then on */
  private make(key: string, len: number, draw: (o: AudioNode) => void) {
    if (this.making.has(key)) return;
    this.making.add(key);
    for (let k = 0; k < 3; k++) {
      const c = new OfflineAudioContext(1, Math.ceil(len * this.c!.sampleRate), this.c!.sampleRate);
      draw(c.destination);
      void c.startRendering().then((b) => { const l = this.ready.get(key); if (l) l.push(b); else this.ready.set(key, [b]); });
    }
  }
  /** play one of them, or draw it on the spot if it is not ready yet */
  private play(o: AudioNode, key: string, draw: (o: AudioNode) => void) {
    const l = this.ready.get(key);
    if (!l) return draw(o);
    const s = this.c!.createBufferSource();
    s.buffer = l[Math.floor(Math.random() * l.length)];
    s.playbackRate.value = 0.96 + Math.random() * 0.08;
    s.connect(o);
    s.start();
    this.n++; s.onended = () => { this.n--; if (!this.kept.has(o)) o.disconnect(); else s.disconnect(); };
  }
  setVolume(v: number) { this.volume = v; if (this.c) this.out.gain.value = v; }
  listen(p: V3, yaw: number) { this.ear = p; this.yaw = yaw; }

  /** where a sound goes in: at a place (null: in one's own hands) */
  /** the ways to the ear, made once and used in turn on a small machine: making five new ones for every shot was half its cost */
  private readonly ways: { g: GainNode; w: GainNode; f?: BiquadFilterNode; pan?: StereoPannerNode }[] = [];
  private readonly own: { g: GainNode; w: GainNode }[] = [];
  private readonly kept = new Set<AudioNode>();
  private way = 0; private ownWay = 0;
  private placed() {
    const c = this.c!, g = c.createGain(), pan = c.createStereoPanner(), f = c.createBiquadFilter(), w = c.createGain();
    f.type = 'lowpass';
    g.connect(f).connect(pan).connect(this.out);
    f.connect(w).connect(this.room);
    return { g, pan, f, w };
  }
  private at(p: V3 | null, gain: number, wet = 0.3): AudioNode | null {
    const c = this.c;
    if (!c || this.n > (this.small ? 24 : 46)) return null;
    if (!p) {
      let q = this.small ? this.own[this.ownWay++ % 6] : undefined;
      if (!q) { const g = c.createGain(), w = c.createGain(); g.connect(this.out); g.connect(w).connect(this.room); q = { g, w }; if (this.small) { this.own.push(q); this.kept.add(g); } }
      q.g.gain.value = gain; q.w.gain.value = wet;
      return q.g;
    }
    const dx = p.x - this.ear.x, dy = p.y - this.ear.y, dz = p.z - this.ear.z, d = Math.hypot(dx, dy, dz);
    if (d > (this.small ? 45 : 70)) return null;
    let q = this.small ? this.ways[this.way++ % 18] : undefined;
    if (!q) { q = this.placed(); if (this.small) { this.ways.push(q); this.kept.add(q.g); } }
    const l = Math.hypot(dx, dz) || 1;
    q.g.gain.value = gain / (1 + d * 0.32);
    q.pan!.pan.value = Math.max(-0.92, Math.min(0.92, ((dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw)) / l) * Math.min(1, d / 1.5)));
    q.f!.frequency.value = this.clear(this.ear, p) ? Math.max(2500, 17000 - d * 260) : Math.max(340, 1500 - d * 45);
    q.w.gain.value = wet * (1 + d * 0.06);
    return q.g;
  }
  private hiss(to: AudioNode, t: number, len: number, gain: number, type: BiquadFilterType, freq: number, q = 0.7, end = freq) {
    const c = to.context, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), w = c.currentTime + t;
    s.buffer = this.noise;
    f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, w); f.frequency.exponentialRampToValueAtTime(Math.max(30, end), w + len);
    g.gain.setValueAtTime(0.0001, w); g.gain.linearRampToValueAtTime(gain, w + 0.0012); g.gain.exponentialRampToValueAtTime(0.0001, w + len);
    s.connect(f).connect(g).connect(to);
    s.start(w, Math.random() * 1.4, len + 0.02);
    if (c === this.c) { this.n++; s.onended = () => this.n--; }
  }
  private tone(to: AudioNode, t: number, len: number, gain: number, f0: number, f1: number, type: OscillatorType = 'sine') {
    const c = to.context, o = c.createOscillator(), g = c.createGain(), w = c.currentTime + t;
    o.type = type; o.frequency.setValueAtTime(f0, w); o.frequency.exponentialRampToValueAtTime(f1, w + len);
    g.gain.setValueAtTime(gain, w); g.gain.exponentialRampToValueAtTime(0.0001, w + len);
    o.connect(g).connect(to); o.start(w); o.stop(w + len + 0.02);
    if (c === this.c) { this.n++; o.onended = () => this.n--; }
  }

  shot(g: GunId, p: V3 | null) { const o = this.at(p, p ? 1.5 : 0.62, 0.55); if (o) this.play(o, `shot:${g}:${!p}`, (q) => this.drawShot(q, g, !p)); }
  private drawShot(o: AudioNode, g: GunId, own: boolean) {
    const [big, sharp, body] = { carbine: [1, 5200, 150], smg: [0.72, 4300, 190], shotgun: [1.35, 2600, 95], dmr: [1.3, 6000, 110], pistol: [0.75, 3800, 210] }[g];
    this.hiss(o, 0, 0.022, 1.5 * big, 'highpass', sharp * 0.5);
    this.hiss(o, 0, 0.11 * big, 1.5 * big, 'lowpass', sharp, 0.6, 420);
    this.tone(o, 0, 0.13 * big, 1.4 * big, body * 1.9, body * 0.32);
    this.hiss(o, 0.01, 0.4 * big, 0.3 * big, 'bandpass', 700, 0.5, 170);
    if (own) this.hiss(o, 0.045, 0.03, 0.16, 'bandpass', 3400, 4);
  }
  hit(p: V3, surf: string) { const o = this.at(p, 0.55), k = ['metal', 'wood', 'plaster'].includes(surf) ? surf : 'stone'; if (o) this.play(o, 'hit:' + k, (q) => this.drawHit(q, k)); }
  private drawHit(o: AudioNode, surf: string) {
    if (surf === 'metal') { this.tone(o, 0, 0.24, 0.35, 2100 + Math.random() * 1300, 1500, 'triangle'); this.hiss(o, 0, 0.03, 0.8, 'highpass', 3500); }
    else if (surf === 'wood') this.hiss(o, 0, 0.07, 1.2, 'bandpass', 900, 1.4, 380);
    else if (surf === 'plaster') this.hiss(o, 0, 0.09, 1, 'bandpass', 1500, 0.8, 500);
    else this.hiss(o, 0, 0.06, 0.9, 'bandpass', 2600, 1, 900);
  }
  whip(p: V3) { const o = this.at(p, 1, 0.1); if (o) this.play(o, 'whip', (q) => this.hiss(q, 0, 0.035, 1.1, 'highpass', 5200)); }
  crumble(p: V3, k: number) { const o = this.at(p, 0.5 + k, 0.4); if (o) this.play(o, k > 0.5 ? 'crumble:1' : 'crumble:0', (q) => this.drawCrumble(q, k)); }
  private drawCrumble(o: AudioNode, k: number) { this.hiss(o, 0, 0.16 + k * 0.2, 1, 'lowpass', 1500, 0.7, 260); for (let i = 0; i < 4 + k * 20; i++) this.hiss(o, 0.08 + Math.random() ** 1.6 * (0.4 + k), 0.03 + Math.random() * 0.05, 0.25 + Math.random() * 0.3, 'bandpass', 500 + Math.random() * 2300, 2); }
  bang(p: V3) { const o = this.at(p, 3.2, 0.9); if (o) this.play(o, 'bang', (q) => this.drawBang(q)); }
  private drawBang(o: AudioNode) { this.tone(o, 0, 0.7, 2.4, 95, 24); this.hiss(o, 0, 0.09, 2, 'lowpass', 9000, 0.6, 900); this.hiss(o, 0.02, 1.3, 1.1, 'lowpass', 900, 0.5, 90); }
  step(p: V3 | null, k: number, surf: 'wood' | 'stone' | 'cloth') { const o = this.at(p, p ? 0.75 * k : 0.13 * k, 0.2); if (o) this.play(o, 'step:' + surf, (q) => this.drawStep(q, surf)); }
  private drawStep(o: AudioNode, surf: 'wood' | 'stone' | 'cloth') { const f = surf === 'wood' ? 170 : surf === 'cloth' ? 120 : 260; this.tone(o, 0, 0.07, surf === 'wood' ? 0.9 : 0.5, f * (0.9 + Math.random() * 0.2), f * 0.5); this.hiss(o, 0.004, 0.05, surf === 'cloth' ? 0.2 : 0.45, 'bandpass', surf === 'stone' ? 1900 : 900, 0.8, 500); }
  /** the parts of a gun and other small hard things */
  click(p: V3 | null, f = 2400, n = 1) { const o = this.at(p, p ? 0.6 : 0.24, 0.12); if (o) for (let i = 0; i < n; i++) { this.hiss(o, i * 0.07, 0.022, 1, 'bandpass', f * (1 - i * 0.18), 5); this.tone(o, i * 0.07, 0.03, 0.16, f * 0.5, f * 0.36, 'square'); } }
  knock(p: V3) { const o = this.at(p, 1.1); if (!o) return; for (let i = 0; i < 3; i++) { this.hiss(o, i * 0.13, 0.05, 1.1, 'bandpass', 760, 2.4, 420); this.tone(o, i * 0.13, 0.06, 0.5, 320, 170); } }
  crash(p: V3) { const o = this.at(p, 1.7, 0.5); if (o) this.play(o, 'crash', (q) => this.drawCrash(q)); }
  private drawCrash(o: AudioNode) { this.tone(o, 0, 0.2, 1.4, 150, 45); for (let i = 0; i < 9; i++) this.hiss(o, Math.random() * 0.22, 0.05 + Math.random() * 0.07, 0.9, 'bandpass', 400 + Math.random() * 1500, 2.2); }
  glass(p: V3) { const o = this.at(p, 1); if (o) this.play(o, 'glass', (q) => this.drawGlass(q)); }
  private drawGlass(o: AudioNode) { for (let i = 0; i < 16; i++) this.tone(o, Math.random() ** 2 * 0.5, 0.09 + Math.random() * 0.16, 0.16, 2600 + Math.random() * 5200, 2300, 'triangle'); this.hiss(o, 0, 0.12, 0.9, 'highpass', 4200); }
  gas(p: V3) { const o = this.at(p, 0.5); if (o) { this.hiss(o, 0, 0.05, 1.2, 'bandpass', 1300, 2); this.hiss(o, 0.05, 3.2, 0.4, 'bandpass', 3600, 0.7, 2300); } }
  rattle(p: V3) { const o = this.at(p, 1.2); if (o) for (let i = 0; i < 12; i++) this.tone(o, i * 0.055 + Math.random() * 0.03, 0.1, 0.3, 1500 + Math.random() * 1500, 1200, 'triangle'); }
  /** the drill at its work: a moment of it, asked for again and again */
  grind(p: V3) { const o = this.at(p, 0.9, 0.5); if (o) this.play(o, 'grind', (q) => this.drawGrind(q)); }
  private drawGrind(o: AudioNode) { const f = 172 + Math.random() * 9; this.tone(o, 0, 0.2, 0.5, f, f * 1.02, 'sawtooth'); this.tone(o, 0, 0.2, 0.22, f * 3.02, f * 3.1, 'square'); this.hiss(o, 0, 0.2, 0.7, 'bandpass', 2900 + Math.random() * 900, 3); }
  beep(p: V3 | null, f = 1250) { const o = this.at(p, p ? 0.8 : 0.2, 0.2); if (o) this.tone(o, 0, 0.07, 0.7, f, f, 'square'); }
  pin(p: V3 | null) { const o = this.at(p, p ? 0.7 : 0.3, 0.15); if (o) { this.tone(o, 0, 0.09, 0.4, 3600, 3300, 'triangle'); this.hiss(o, 0.05, 0.16, 0.5, 'bandpass', 900, 0.8, 1800); } }
  /** a stun grenade: a crack, and for whoever was looking, a long whistle with the world a long way off */
  crack(p: V3) { const o = this.at(p, 3.4, 0.8); if (o) { this.hiss(o, 0, 0.05, 2.4, 'highpass', 2400); this.tone(o, 0, 0.18, 1.6, 420, 60); this.hiss(o, 0.02, 0.6, 0.6, 'lowpass', 2600, 0.6, 200); } }
  ring(secs: number) { const o = this.at(null, 0.13, 0); if (!o) return; this.tone(o, 0, secs, 0.9, 5200, 5120); this.tone(o, 0, secs * 0.8, 0.5, 3180, 3150); if (this.c) { const w = this.c.currentTime; this.out.gain.setValueAtTime(this.volume * 0.35, w); this.out.gain.linearRampToValueAtTime(this.volume, w + secs); } }
  swish() { const o = this.at(null, 0.4, 0.05); if (o) this.hiss(o, 0, 0.16, 0.9, 'bandpass', 700, 0.9, 1900); }
  thump(p: V3 | null) { const o = this.at(p, 1); if (o) { this.tone(o, 0, 0.12, 1.2, 160, 55); this.hiss(o, 0, 0.07, 0.8, 'lowpass', 1400, 0.8, 300); } }
  /** a rover's little motors */
  whirr(p: V3 | null, k: number) { const o = this.at(p, p ? 0.32 : 0.05, 0.1); if (o) { this.tone(o, 0, 0.12, 0.6 * k, 310 + k * 260, 320 + k * 270, 'sawtooth'); this.tone(o, 0, 0.12, 0.3 * k, 930 + k * 500, 940 + k * 510, 'triangle'); } }
  alarm() { const o = this.at(null, 0.16, 0.4); if (o) for (let i = 0; i < 3; i++) { this.tone(o, i * 0.22, 0.1, 0.8, 660, 660, 'square'); this.tone(o, i * 0.22 + 0.1, 0.1, 0.8, 495, 495, 'square'); } }
  hurt() { const o = this.at(null, 0.5); if (o) { this.tone(o, 0, 0.16, 0.9, 130, 60); this.hiss(o, 0, 0.09, 0.5, 'lowpass', 700); } }
  tick(good = true) { const o = this.at(null, 0.17, 0); if (o) this.tone(o, 0, 0.05, 1, good ? 1500 : 760, good ? 1300 : 600, 'triangle'); }
  got() { const o = this.at(null, 0.2, 0.05); if (o) { this.tone(o, 0, 0.08, 1, 880, 860, 'triangle'); this.tone(o, 0.07, 0.16, 0.9, 1320, 1290, 'triangle'); } }
  end(won: boolean) { const o = this.at(null, 0.22, 0.6); if (o) (won ? [392, 494, 587, 784] : [392, 370, 311, 247]).forEach((f, i) => { this.tone(o, i * 0.15, 0.7, 0.6, f, f * 0.995, 'triangle'); this.tone(o, i * 0.15, 0.7, 0.3, f / 2, f / 2); }); }
}
