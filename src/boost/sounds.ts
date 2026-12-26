/**
 * Boostball's bigger sounds, made once when sound is unlocked: the engine, as a V8's exhaust worked out
 * firing by firing (loops played faster as the revs rise, in place of a bare oscillator), and the room a stadium
 * puts round everything. The crowd is a recording (public/audio/crowd).
 */

/** how many times a second it fires in the loops as made */
export const ENGINE_HZ = 160;

/** a V8 at steady revs, two seconds of it (small: one, at half the detail, a quarter of the work). load 1: foot down, open and rasping; 0: off the throttle, a burble */
export function engineLoop(ctx: BaseAudioContext, load: number, seed = 1, small = false): AudioBuffer {
  const sr = small ? 22050 : ctx.sampleRate;
  // (a whole number of turns, so the end runs into the beginning)
  const cycles = small ? 20 : 40, n = Math.round((cycles * 8 * sr) / ENGINE_HZ);
  const buf = ctx.createBuffer(1, n, sr), d = buf.getChannelData(0);
  let s = seed * 7919;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  // each cylinder its own strength and its own hair early or late (a cross-plane crank fires unevenly down each pipe:
  // the beat you hear is that)
  const amp = [1, 0.62, 0.86, 0.7, 1.05, 0.58, 0.9, 0.74], late = [0, 0.09, -0.05, 0.05, 0, 0.1, -0.06, 0.03];
  const step = sr / ENGINE_HZ, dec = sr * (0.0016 + 0.0012 * (1 - load));
  for (let k = 0; k < cycles * 8; k++) {
    const c = k % 8, a = amp[c] * (0.9 + 0.2 * rnd()) * (load > 0.5 || rnd() < 0.86 ? 1 : 0.35), at = (k + late[c] + (rnd() - 0.5) * 0.04) * step;
    const len = Math.floor(dec * 7);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const e = Math.exp(-i / dec) * Math.min(1, i / (sr * 0.0002));
      // the pulse of pressure, and the tearing noise riding on it
      lp += ((rnd() * 2 - 1) - lp) * (0.25 + 0.35 * load);
      const p = (Math.floor(at) + i + n * 2) % n;
      d[p] += a * e * (Math.sin((i / sr) * Math.PI * 2 * 92) * 0.9 + 0.55 + lp * (0.5 + 1.1 * load));
    }
  }
  // the pipe and the box: a few resonances, run round twice so the loop joins
  const out = new Float32Array(n);
  for (const [f, q, g] of [[95, 2.2, 1.0], [240, 3, 0.75], [520, 3.5, 0.42 + 0.2 * load], [1150, 3, 0.12 + 0.3 * load], [2600, 2, 0.02 + 0.14 * load]]) {
    const w = (2 * Math.PI * f) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b0 = al / a0, a1 = (-2 * Math.cos(w)) / a0, a2 = (1 - al) / a0;
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let r = 0; r < 2; r++)
      for (let i = 0; i < n; i++) {
        const x = d[i], y = b0 * (x - x2) - a1 * y1 - a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        if (r) out[i] += y * g;
      }
  }
  let sq = 0;
  for (const v of out) sq += v * v;
  const k = 0.3 / Math.sqrt(sq / n);
  for (let i = 0; i < n; i++) d[i] = Math.tanh(out[i] * k * (1.2 + load));
  return buf;
}

/** the stadium: a slap off the far stand, then a wash that dies in a second and a half */
export function stadiumRoom(ctx: BaseAudioContext): AudioBuffer {
  const sr = ctx.sampleRate, n = Math.floor(sr * 1.7), b = ctx.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      lp += ((Math.random() * 2 - 1) - lp) * (0.45 * Math.exp(-t * 1.6) + 0.06);
      d[i] = t < 0.035 ? 0 : lp * Math.exp(-(t - 0.035) * 3.4) * 0.5;
    }
    for (const [t, g] of [[0.062, 0.5], [0.118, 0.32], [0.171, 0.2]]) d[Math.floor((t + c * 0.007) * sr)] += g;
  }
  return b;
}

export interface CrowdTape { bed: AudioBuffer; burst: AudioBuffer; gasp: AudioBuffer; swell: AudioBuffer }
export async function crowdTape(ctx: BaseAudioContext): Promise<CrowdTape | null> {
  try {
    const get = async (n: string) => ctx.decodeAudioData(await (await fetch(`${import.meta.env.BASE_URL}audio/crowd/${n}.mp3`)).arrayBuffer());
    const [bed, burst, gasp, swell] = await Promise.all(['bed', 'burst', 'gasp', 'swell'].map(get));
    return { bed, burst, gasp, swell };
  } catch {
    return null;
  }
}
