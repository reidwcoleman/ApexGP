/**
 * `param.setTargetAtTime(v, t, tc)`, but only when it changes something. Engines, crowds and wind set a
 * handful of parameters on every sound every frame; each call lands in the audio thread's timeline as an
 * event, and on a slow processor (a Chromebook) those calls were a sixth of the frame. A value within
 * `eps` (relative) of the last one sent is skipped, unless a quarter of a second has gone by, so a slow
 * drift still arrives and the ear can't tell.
 */
const last = new WeakMap<AudioParam, { v: number; t: number }>();

export function glide(param: AudioParam, v: number, t: number, tc: number, eps = 0.02): void {
  const l = last.get(param);
  if (l) {
    const d = Math.abs(v - l.v);
    if (d <= eps * Math.max(Math.abs(l.v), Math.abs(v), 1e-3) && t - l.t < 0.25) return;
    l.v = v;
    l.t = t;
  } else last.set(param, { v, t });
  param.setTargetAtTime(v, t, tc);
}
