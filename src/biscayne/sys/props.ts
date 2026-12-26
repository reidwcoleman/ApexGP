import type { Ctx } from '../ctx';
import { loadBx, ROOT } from '../bx';
import { layers, loadModels, picture, type Model } from '../props/lib';
import { carAt, clockNow, clockWas, dotWide, farMaterial, frameNo, hardMaterial, plantMaterial } from '../props/mats';
import { FarField, ROW, Scatter } from '../props/scatter';
import { Placer, type Table } from '../props/place';
import { namesPicture } from '../props/names';
import { Knock } from '../props/knock';
import { makeJets } from '../props/jet';
import { Wires } from '../props/wires';
import { Lawn } from '../props/lawn';
import { Birds, Drift } from '../props/small';
import { testYard } from '../props/testyard';
/** Everything that stands about in the city: palms, trees, gardens, street furniture, the beach, boats. See docs in tools/biscayne/blender/props/README.md
 *  ctx.sys.props: `.placer.put(model, x, y, z, yaw, size, [r, g, b, own])` stands one more thing up (call `.scatter.build()` after), `.knock.fell(key, i, vx, vz, null)`, events prop_down {type, x, y, z, mass, v, by} and prop_bump */
/** ?thin=1: palm leaflets as narrow as they are (for comparing) */ const thin = new URLSearchParams(location.search).has('thin'); let D: Drift | null = null, B: Birds | null = null; let S: Scatter, P: Placer, K: Knock, G: Lawn | null = null, F: FarField | null = null, W: Wires | null = null, c: Ctx, jets: (k: Knock) => void, clock = 0;
const json = (f: string) => fetch(ROOT + f).then((r) => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)).catch(() => null);
export default { name: 'props',
  async init(ctx: Ctx) { c = ctx; let left = 14; const total = left, tick = <A>(p: Promise<A>) => p.then((v) => (c.progress('props', 1 - --left / total), v));
    const yard = c.q.has('yard'), things = yard ? null : await loadBx('geo/things.binz').catch(() => null), extra = yard ? null : await loadBx('props/extra.binz').catch(() => null);
    const [plants, hards, leaf, leafN, bark, barkN, far, farN, cells, tex, texN, signs, ads, map] = await Promise.all([tick(loadModels('plants.binz')), tick(loadModels('things.binz')), tick(layers(['leaf0.webp', 'leaf1.webp', 'leaf2.webp'], 2048, 2048, true)), tick(layers(['leafn0.webp', 'leafn1.webp', 'leafn2.webp'], 1024, 1024, false)), tick(layers(['bark.webp'], 512, 1024, true, 7)), tick(layers(['barkn.webp'], 256, 512, false, 7)), tick(picture('far.webp', true)), tick(picture('farn.webp', false)), tick(json('props/far.json')), tick(layers(['hard.webp'], 512, 512, true, 4, 4)), tick(layers(['hardn.webp'], 512, 512, false, 4, 4)), tick(picture('signs.webp', true)), tick(picture('ads.webp', true)), tick(json('geo/map.json'))]);
    const seen = new Map<string, number>(); for (const s of map?.streets ?? []) if (s.name) seen.set(s.name, (seen.get(s.name) ?? 0) + s.pts.length + (s.cls === undefined ? 0 : 5)); const names = namesPicture([...seen].sort((a, b) => b[1] - a[1]).map((x) => x[0]).concat(map ? [] : ['Ocean Drive', '10th Street', 'Collins Avenue']));
    const plant = { soft: plantMaterial(leaf, leafN, bark, barkN), solid: plantMaterial(leaf, leafN, bark, barkN, true) }, hard = { soft: hardMaterial(tex, texN, signs, ads, names.tex), solid: hardMaterial(tex, texN, signs, ads, names.tex, true) }, models: Record<string, Model> = { ...plants, ...hards };
    S = new Scatter(c); P = new Placer(c, S, models, { plant, hard }, map, names.id); K = new Knock(c, S, P); jets = makeJets(S.group);
    const tables: Record<string, Table> = things ? { ...(things.a as any) } : testYard(); for (const [k, v] of Object.entries(extra?.a ?? {})) { const o = tables[k]; if (o) { const j = new Float32Array(o.length + v.length); j.set(o); j.set(v as any, o.length); tables[k] = j; } else tables[k] = v as any; }
    if (c.quality !== 'low') { G = new Lawn(c, S.group); if (!yard) { D = new Drift(c, S.group, c.quality === 'medium' ? 90 : 170); B = new Birds(c, S.group); } }
    P.all(tables); const trees = S.kinds.filter((k) => k.model.H), list = Object.keys(cells ?? {}), reach = (n: string) => P.kinds.get(n)?.opts.far.at(-1) ?? 100; if (trees.length && list.length) F = new FarField(trees, new Map(list.map((n, i) => [n, i])), farMaterial(far, farN, list.map((n) => [...cells[n], reach(n), models[n]?.H ?? 8])), Math.min(...list.map(reach)), c, S.group); if (tables.wire?.length) W = new Wires(c, S.group, tables.wire); },
  update(dt: number, t: number) { frameNo.value = (frameNo.value + 1) % 64; clockWas.value = clockNow.value; clockNow.value = t; carAt.value.set(c.focus.x, c.focus.y + .7, c.focus.z); dotWide.value = thin ? 0 : 2 * Math.tan(c.camera.fov * Math.PI / 360) / (c.sys.engine?.size?.[1] ?? innerHeight); K.update(dt); jets(K); this.lights(t); S.update(); F?.update(); G?.update(); W?.update(); D?.update(dt); B?.update(dt); },
  /** traffic signals: asked from the traffic part a few times a second, a plain clock until it is there */
  lights(t: number) { if (t - clock < .12) return; clock = t; const tr = c.sys.traffic, code: any = { red: 0, yellow: 1, green: 2 }; for (const s of P.signals) { let v: number; const st = tr?.signal?.(s.group); if (st) v = code[st] ?? 0; else { const p = (t + (s.group % 2) * 15) % 30; v = p < 12 ? 2 : p < 15 ? 1 : 0; } if (s.ped) v = v === 0 ? 1 : v === 1 ? 0 : 0; if (v !== s.last) { s.last = v; s.kind.rows[s.row * ROW + 11] = v; S.touch(s.kind); } } },
  stats() { return { draws: S.drawn, tris: Math.round(S.tris), uploads: S.uploads, ms: +S.cost.toFixed(2), kinds: S.kinds.length, things: S.kinds.reduce((a, k) => a + k.n, 0), down: K.bodies.length, grass: G?.count ?? 0, leaves: D?.flying ?? 0, birds: B?.shown ?? 0, far: F?.count ?? 0 }; },
  get scatter() { return S; }, get placer() { return P; }, get knock() { return K; }, get birds() { return B; }, get drift() { return D; } };
