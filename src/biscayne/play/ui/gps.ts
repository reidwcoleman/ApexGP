import type { Near, Net, Way } from '../net';
/** The way to a place: worked out over the lanes of the city (play/net.ts) as one may drive them, told turn by turn, and worked out anew when the driver takes another street. No three.js here: tools/biscayne/gps_test.mjs runs it too.
 *  `p.gps.to({ x, z, name })` from anywhere (map, phone, rides), `p.gps.to(null)` ends it. The line itself stays in `p.route`, as before */
export type TurnKind = 'left' | 'right' | 'keepleft' | 'keepright' | 'uturn' | 'straight' | 'arrive';
export interface Turn { kind: TurnKind; text: string; /** the street it leads into */ name: string; /** metres along the line where it begins and is over */ s: number; e: number }
export interface Goal { x: number; z: number; y?: number; yaw?: number; name?: string }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), WORD: Record<TurnKind, string> = { left: 'Turn Left', right: 'Turn Right', keepleft: 'Keep Left', keepright: 'Keep Right', uturn: 'Make a U-Turn', straight: 'Continue', arrive: 'Arrive' };
/** a metre of motorway counts for less than a metre of side street: the way a person who knows the city would take */ const DEAR = [.76, .86, .87, .95, 1.1, 1.7], /** (more than the cheapest metre: far fewer lanes are looked at, and the ways come out no longer) */ LOW = 1;
export class Router {
  private g: Float32Array; private from: Int32Array; private seen: Uint32Array; private shut: Uint32Array; private run = 0; private hf: Float32Array; private hl: Int32Array; private cost: Float32Array; /** ms the last search took, lanes looked at */ ms = 0; looked = 0;
  constructor(private n: Net) {
    const N = n.n, a = n.a, loops = (n as any).loops as Set<number>; this.g = new Float32Array(N); this.from = new Int32Array(N); this.seen = new Uint32Array(N); this.shut = new Uint32Array(N); this.hf = new Float32Array(N * 4); this.hl = new Int32Array(N * 4); this.cost = new Float32Array(N);
    for (let l = 0; l < N; l++) { let c = n.len[l] * DEAR[a.cls[l]]; if (a.kind[l] === 1) { const t = this.bend(l); if (Math.abs(t) > .6) c += t > 0 ? 24 : 14; /* (left crosses the others) */ if (Math.abs(t) > 2.6) c += 160; } c += a.sig[l] >= 0 ? 14 : a.stop[l] ? 9 : 0; this.cost[l] = loops.has(l) ? 1e9 : c; }
    /* here and there the lanes stop short of a crossing although the street goes on (Venetian Way at East Rivo Alto Drive): without this the way would lead round the block */
    for (let l = 0; l < N; l++) { if (a.kind[l] || a.cls[l] > 3 || !n.name(l) || loops.has(l) || n.len[l] < 6) continue; let on = false; for (let k = a.ns[l]; k < a.ns[l + 1] && !on; k++) { const m = a.nx[k]; if (a.kind[m] === 0) on = true; else if (Math.abs(this.bend(m)) < .6) for (let q = a.ns[m]; q < a.ns[m + 1]; q++) if (a.road[a.nx[q]] === a.road[l]) on = true; } if (on || a.left[l] >= 0 || a.right[l] >= 0) continue;
      const e = (a.ls[l + 1] - 1) * 3, x = a.lp[e], y = a.lp[e + 1], z = a.lp[e + 2], yaw = Math.atan2(x - a.lp[e - 3], z - a.lp[e - 1]); for (let d = 14; d <= 34; d += 5) { const q = n.near(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, y, yaw, 4, (m) => m !== l && a.kind[m] === 0 && a.road[m] === a.road[l] && !loops.has(m)); if (q && Math.cos(q.yaw - yaw) > .96 && Math.abs(q.y - y) < 1.5 && q.i - a.ls[q.lane] < 4) { this.jump.set(l, q.lane); break; } } }
  }
  /** streets that go on without a lane through the crossing */ jump = new Map<number, number>();
  /** lanes that hang together: from each of them one gets to every other. Nobody is sent to a yard with no way in */ private whole: Uint8Array | null = null;
  main(): Uint8Array { if (this.whole) return this.whole; const { ns, nx, left, right, cls } = this.n.a, N = this.n.n, back: number[][] = Array.from({ length: N }, () => []), ok = (l: number) => l >= 0 && this.cost[l] < 1e8, next = (l: number, f: (m: number) => void) => { for (let k = ns[l]; k < ns[l + 1]; k++) f(nx[k]); f(left[l]); f(right[l]); const j = this.jump.get(l); if (j !== undefined) f(j); }; for (let l = 0; l < N; l++) if (ok(l)) next(l, (m) => { if (ok(m)) back[m].push(l); }); let first = 0, len = 0; for (let l = 0; l < N; l++) if (cls[l] === 2 && ok(l) && this.n.len[l] > len) { len = this.n.len[l]; first = l; }
    const flood = (go: (l: number, f: (m: number) => void) => void) => { const m = new Uint8Array(N), q = [first]; m[first] = 1; while (q.length) go(q.pop()!, (t) => { if (ok(t) && !m[t]) { m[t] = 1; q.push(t); } }); return m; }, a = flood(next), b = flood((l, f) => back[l].forEach(f)); for (let l = 0; l < N; l++) a[l] &= b[l]; return this.whole = a; }
  /** how far a lane turns from its beginning to its end, + left */ bend(l: number) { const { lp, ls } = this.n.a, i = ls[l] * 3, e = (ls[l + 1] - 1) * 3; if (e - i < 6) return 0; return wrap(Math.atan2(lp[e] - lp[e - 3], lp[e + 2] - lp[e - 1]) - Math.atan2(lp[i + 3] - lp[i], lp[i + 5] - lp[i + 2])); }
  /** from here to there; `ends`: any of these will do */
  way(from: Near, ends: Near[]): { lanes: number[]; end: Near } | null {
    const { g, from: up, seen, shut, hf, hl, cost } = this, a = this.n.a, { lp, ls, ns, nx, left, right } = a, R = ++this.run, cap = hf.length, t0 = performance.now(), tx = ends[0].x, tz = ends[0].z, end = new Map(ends.map((e) => [e.lane, e])); let n = 0, looked = 0;
    const put = (f: number, l: number) => { if (n >= cap) return; let i = n++; while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hf[i] = hf[p]; hl[i] = hl[p]; i = p; } hf[i] = f; hl[i] = l; };
    const h = (l: number) => { const e = (ls[l + 1] - 1) * 3; return Math.max(0, Math.hypot(lp[e] - tx, lp[e + 2] - tz) - 30) * LOW; };
    const go = (m: number, k: number, by: number) => { if (m < 0 || shut[m] === R || k > 1e8 || seen[m] === R && g[m] <= k) return; seen[m] = R; g[m] = k; up[m] = by; put(k + h(m), m); };
    seen[from.lane] = R; g[from.lane] = 0; up[from.lane] = -1; put(0, from.lane); let hit: Near | null = null;
    /* the goal lies on this very lane but behind the car: round the block and in again, so its beginning may be reached a second time */ const back = end.get(from.lane), again = !!back && (back.i < from.i || back.i === from.i && back.k < from.k); let via = -1;
    while (n) {
      const l = hl[0], f = hf[--n], q = hl[n]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; hf[i] = hf[c]; hl[i] = hl[c]; i = c; } hf[i] = f; hl[i] = q; if (shut[l] === R) continue; shut[l] = R; looked++;
      if (end.has(l) && !(again && l === from.lane)) { hit = end.get(l)!; break; } const k = g[l] + cost[l]; if (cost[l] < 1e8 || l === from.lane) for (let j = ns[l]; j < ns[l + 1]; j++) { if (again && nx[j] === from.lane) { hit = back!; via = l; break; } go(nx[j], l === from.lane ? this.n.len[l] : k, l); } if (hit) break; const over = this.jump.get(l); if (over !== undefined) go(over, k + 22, l); go(left[l], g[l] + 9, l); go(right[l], g[l] + 9, l);
    }
    this.ms = performance.now() - t0; this.looked = looked; if (!hit) return null; const lanes = [hit.lane]; let l = via >= 0 ? via : up[hit.lane]; for (let i = 0; l >= 0 && i < 5000; i++) { lanes.push(l); if (l === from.lane) break; l = up[l]; } lanes.reverse(); return { lanes, end: hit };
  }
  /** the lanes one may stop in to have arrived: the nearest, and those just beside it that go the other way */
  goals(q: Goal): Near[] { const N = this.n, M = this.main(), ok = (l: number) => N.a.kind[l] === 0 && M[l] === 1, a = N.near(q.x, q.z, q.y, q.yaw, 60, ok) ?? N.near(q.x, q.z, q.y, undefined, 700, ok); if (!a) return []; if (q.yaw !== undefined) return [a]; const b = N.near(q.x, q.z, a.y, a.yaw + Math.PI, a.d + 14, (l) => ok(l) && l !== a.lane && N.a.road[l] === N.a.road[a.lane]); return b && Math.abs(b.y - a.y) < 1.5 && Math.cos(b.yaw - a.yaw) < -.5 ? [a, b] : [a]; }
  route(x: number, z: number, y: number, yaw: number, q: Goal): Way | null { const N = this.n, ok = (l: number) => N.a.kind[l] === 0, ends = this.goals(q), a = N.near(x, z, y, yaw, 14) ?? N.near(x, z, y, yaw, 200, ok) ?? N.near(x, z, undefined, undefined, 900, ok); if (!a || !ends.length) return null; let w = this.way(a, ends); if (!w) { /* (a lane that leads nowhere: from the next street) */ const M = this.main(), b = N.near(x, z, y, yaw, 400, (l) => ok(l) && M[l] === 1); if (b) w = this.way(b, ends); if (w) return (N as any).line(w.lanes, b, w.end); } return w && (N as any).line(w.lanes, a, w.end); }
  /** what has to be done along a line, in order; the last one is the arrival */
  turns(w: Way, name: string): Turn[] {
    const N = this.n, a = N.a, p = w.p, m = p.length / 3, S = new Float32Array(m), out: Turn[] = []; for (let i = 1; i < m; i++) S[i] = S[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]); const L = S[m - 1]; let at = 0;
    const find = (x: number, z: number) => { let b = at, d = 1e9; for (let i = at; i < m && S[i] < S[at] + 900; i++) { const q = (p[i * 3] - x) ** 2 + (p[i * 3 + 2] - z) ** 2; if (q < d) { d = q; b = i; } else if (d < 9 && q > 900) break; } at = b; return b; }, spot = (s: number): [number, number] => { s = Math.max(0, Math.min(L, s)); let i = 1; while (i < m - 1 && S[i] < s) i++; const k = (s - S[i - 1]) / (S[i] - S[i - 1] || 1), o = i * 3; return [p[o - 3] + (p[o] - p[o - 3]) * k, p[o - 1] + (p[o + 2] - p[o - 1]) * k]; }, dir = (s: number, e: number) => { const A = spot(s), B = spot(e); return Math.atan2(B[0] - A[0], B[1] - A[1]); };
    const n = w.lanes.length; for (let i = 0; i < n; i++) {
      if (a.kind[w.lanes[i]] !== 1) continue; /* one crossing = all lanes through it, also where the middle of a wide street lies between two of them */ let j = i; for (let k = i + 1, gap = 0; k < n && gap < 24; k++) { if (a.kind[w.lanes[k]] === 1) { j = k; gap = 0; } else gap += N.len[w.lanes[k]]; }
      const l0 = w.lanes[i], l1 = w.lanes[j], f = a.ls[l0] * 3, e = (a.ls[l1 + 1] - 1) * 3, s = i ? S[find(a.lp[f], a.lp[f + 2])] : 0, t = S[find(a.lp[e], a.lp[e + 2])]; const before = w.lanes[i - 1], after = w.lanes[j + 1]; i = j; if (t < s || L - s < 12) continue;
      const turn = wrap(dir(t + 1, t + 13) - dir(s - 13, s - 1)), q = Math.abs(turn), to = after !== undefined ? N.name(after) : ''; let kind: TurnKind | null = q > 2.55 ? 'uturn' : q > .72 ? turn > 0 ? 'left' : 'right' : null;
      if (!kind && before !== undefined) { /* nearly straight on: worth a word only where another way leads off at a small angle (slip roads, forks) */ const mine = dir(s, s + 45), others = new Set<number>(), row = [before]; for (const side of [a.left, a.right]) for (let l = side[before], c = 0; l >= 0 && c < 5; l = side[l], c++) row.push(l); for (const l of row) for (let k = a.ns[l]; k < a.ns[l + 1]; k++) if (!w.lanes.includes(a.nx[k])) others.add(a.nx[k]); let L1 = 0, R1 = 0; const cls = after !== undefined ? a.cls[after] : 9, road = after !== undefined ? a.road[after] : -1;
        for (const o of others) { /* 45 m down the other way */ let l = o, d = 45, k = 0; while (N.len[l] < d && a.ns[l + 1] > a.ns[l] && k++ < 6) { d -= N.len[l]; l = a.nx[a.ns[l]]; } if (a.kind[l] === 0 && a.road[l] === road && a.cls[l] === cls) continue; const o0 = a.ls[o] * 3, o1 = Math.min(a.ls[l] + Math.max(1, Math.round((a.ls[l + 1] - 1 - a.ls[l]) * Math.min(1, d / N.len[l]))), a.ls[l + 1] - 1) * 3, g = wrap(Math.atan2(a.lp[o1] - a.lp[o0], a.lp[o1 + 2] - a.lp[o0 + 2]) - mine); if (Math.abs(g) < .035 || Math.abs(g) > .75) continue; if (g > 0) L1++; else R1++; }
        if ((cls <= 1 || a.cls[before] <= 1 || q > .3) && L1 + R1) kind = L1 && !R1 ? 'keepright' : R1 && !L1 ? 'keepleft' : q > .12 ? turn > 0 ? 'keepleft' : 'keepright' : null; }
      if (!kind) continue; const last = out[out.length - 1]; if (last && kind.startsWith('keep') && last.kind === kind && s - last.e < 60) { last.e = t; continue; } out.push({ kind, text: WORD[kind], name: to.replace(/^I (?=\d)/, 'I-'), s, e: Math.max(t, s + 4) });
    }
    out.push({ kind: 'arrive', text: WORD.arrive, name, s: L, e: L + 1e3 }); return out;
  }
}
/** the part that knows the player */
export class Gps {
  router: Router; private of: any = null; private S = new Float32Array(1); turns: Turn[] = []; private k = 0; /** the place on the line: point before the car, metres from the start, metres beside it */ i = 0; s = 0; off = 0; length = 0; private lost = 0; private against = 0; private rest = 0; /** "Continue" for a moment after a turn */ private calm = 0; private goal: Goal | null = null;
  constructor(private p: any) { this.router = new Router(p.city.net); this.router.main(); { /* while the city loads: a few ways, so that the first one asked for is as quick as the hundredth */ const l = p.city.places; for (let i = 0; i < l.length; i += 6) { const a = l[i], w = this.router.route(a.x, a.z, a.y, a.yaw, l[(i + 17) % l.length]); if (w) this.router.turns(w, ''); } } p.gps = this; p.setRoute = (q: Goal | null) => this.to(q); }
  /** the way there, at once (a few milliseconds); null = no more way. False: no road leads there */
  to(q: Goal | null): boolean {
    const p = this.p; if (!q) { p.route = null; this.goal = null; return true; } if (p.fun?.run) return false; /* (a sprint keeps its own line) */
    const s = p.here ?? p.sim, w = this.router.route(s.x, s.z, s.y, s.yaw, q); if (!w || w.p.length < 6) { p.route = null; p.say({ title: 'No road leads there', kind: 'bad' }); return false; } p.route = { ...w, name: q.name ?? '' }; this.goal = { ...q }; this.adopt(); return true;
  }
  /** lines also come from elsewhere (lifts, sprints): whatever lies in p.route is told */
  private adopt() { const r = this.p.route, p = r.p, n = p.length / 3, S = this.S = new Float32Array(n); for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 2] - p[i * 3 - 1]); if (this.goal && Math.hypot(this.goal.x - p[n * 3 - 3], this.goal.z - p[n * 3 - 1]) > 80) this.goal = null; this.of = r; this.length = S[n - 1]; this.turns = this.p.fun?.run ? [] : this.router.turns(r, r.name ?? ''); this.k = this.i = this.s = 0; this.lost = this.against = 0; this.calm = 4; }
  /** metres still to drive; 0 without a way */ get left() { return this.of ? Math.max(0, this.length - this.s) : 0; }
  get end(): [number, number, number] | null { const q = this.of?.p; return q ? [q[q.length - 3], q[q.length - 2], q[q.length - 1]] : null; }
  update(dt: number) {
    const P = this.p, r = P.route; if (r !== this.of) { if (!r) { this.of = null; this.turns = []; return; } this.adopt(); } if (!r) return; const s = P.here ?? P.sim, p = r.p as number[], n = p.length / 3;
    // where on the line: only a little way on from last time, so that a street crossed twice is not mistaken
    let best = 1e9, at = this.i, k0 = 0; const S = this.S, from = Math.max(0, this.i - 3); for (let i = from; i < n - 1 && S[i] < S[this.i] + 90; i++) { const o = i * 3, ux = p[o + 3] - p[o], uz = p[o + 5] - p[o + 2], k = Math.max(0, Math.min(1, ((s.x - p[o]) * ux + (s.z - p[o + 2]) * uz) / (ux * ux + uz * uz || 1))), d = Math.hypot(p[o] + ux * k - s.x, p[o + 2] + uz * k - s.z) + Math.max(0, S[i] - S[this.i] - 25) * .02; if (d < best) { best = d; at = i; k0 = k; } }
    this.i = at; this.off = best; this.s = S[at] + (S[at + 1] - S[at]) * k0; while (this.k < this.turns.length - 1 && this.s > this.turns[this.k].e) { this.k++; this.calm = 4; } if (s.speed > 2) this.calm -= dt;
    if (P.fun?.run) return; const o = at * 3, dir = Math.atan2(p[o + 3] - p[o], p[o + 5] - p[o + 2]); this.lost = best > 22 ? this.lost + dt * (best > 40 ? 2 : 1) : 0; this.against = s.v > 3 && Math.cos(dir - s.yaw) < -.35 ? this.against + dt : 0; this.rest -= dt;
    if ((this.lost > 1.1 || this.against > 1.4) && this.rest < 0 && s.air < .3) { this.rest = 1.6; this.again(); }
  }
  /** another street was taken: the way from here, without a word */
  private again() { const P = this.p, s = P.here ?? P.sim, e = this.end!, q = this.goal ?? { x: e[0], y: e[1], z: e[2] }, w = this.router.route(s.x, s.z, s.y, s.yaw, q); this.lost = this.against = 0; if (!w || w.p.length < 6) return; const g = this.goal; P.route = { ...w, name: P.route.name }; this.goal = g; this.adopt(); this.calm = 0; }
  /** what the card says now, or null */
  card(): { kind: TurnKind; text: string; d: number; name: string } | null {
    if (!this.of || !this.turns.length) return null; const t = this.turns[this.k], d = Math.max(0, t.s - this.s), v = this.p.sim.speed, soon = Math.max(95, Math.min(260, 60 + v * 6)); if (d < soon) return { kind: t.kind, text: t.text, d, name: t.name };
    return this.calm > 0 && this.k < this.turns.length ? { kind: 'straight', text: WORD.straight, d, name: '' } : null;
  }
}
/** "42 ft", "2.13 mi" */
export const farText = (d: number, u: 'mph' | 'kmh') => { if (u === 'mph') { const f = d * 3.28084; return f < 1000 ? `${Math.round(f)} ft` : `${(d / 1609.34).toFixed(2)} mi`; } return d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 1e4 ? 2 : 1)} km`; };
