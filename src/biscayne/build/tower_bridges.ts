import * as THREE from 'three/webgpu';
import { attribute, mix, positionWorld, sin, vec3 } from 'three/tsl';
import type { Ctx } from '../ctx';
import { ROOT, loadBx } from '../bx';
import { nits } from '../gfx/surface';
import { LAYER } from '../gfx/shadows';
import { U } from '../uniforms';
/** The coloured lights of the causeways after dark: a band of light under the parapet of the port bridge and the MacArthur Causeway, and a wash down their sides, as on the real bridges. One mesh, drawn only at night; the bay mirrors it like the rest of the skyline. */
let mesh: THREE.Mesh | null = null;
export const bridges = { async init(ctx: Ctx) {
    if (ctx.quality === 'low') return; const [bx, map] = await Promise.all([loadBx('geo/walls.binz'), fetch(ROOT + 'geo/map.json').then((r) => r.json())]), w = bx.a.walls as Float32Array, near = (x: number, z: number): number => { for (const [k, l] of lines) for (let i = 1; i < l.length; i++) { const ax = l[i - 1][0], az = l[i - 1][1], dx = l[i][0] - ax, dz = l[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(ax + dx * t - x, az + dz * t - z) < 17) return k; } return -1; };
    const lines: [number, number[][]][] = map.streets.filter((s: any) => /^(Port Boulevard|MacArthur Causeway)$/.test(s.name)).map((s: any) => [s.name[0] === 'P' ? 0 : 1, s.pts]); const pos: number[] = [], tone: number[] = [], idx: number[] = [];
    for (let i = 0; i < w.length; i += 6) { const [x0, z0, x1, z1, y0, y1] = w.subarray(i, i + 6), mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, top = Math.max(y0, y1); if (mx < -2900 || mx > 1900 || top < 5.2) continue; const k = near(mx, mz); if (k < 0) continue; const L = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / L * .24, nz = (x1 - x0) / L * .24;
      for (const e of [-1, 1]) for (const [a, b, g0, g1] of [[top - .95, top - .72, 1, 1], [top - 2.4, top - .95, .02, .3]]) { const s = pos.length / 3; for (const [x, z, y, g] of [[x0, z0, a, g0], [x1, z1, a, g0], [x1, z1, b, g1], [x0, z0, b, g1]]) { pos.push(x + nx * e, y, z + nz * e); tone.push(g, k); } idx.push(s, s + 1, s + 2, s, s + 2, s + 3); } }
    if (!idx.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(tone), 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide }), t = attribute('tone', 'vec2') as any, k = sin(positionWorld.x.mul(.004).add(U.time.mul(.12))).mul(.5).add(.5) as any, blue = vec3(.07, .12, 1), violet = vec3(.42, .06, 1), rose = vec3(1, .08, .5); m.name = 'bridge lights'; m.colorNode = vec3(.32, .31, .3); m.roughnessNode = vec3(.8).x; m.emissiveNode = (mix(mix(blue, violet, k.mul(.55)), mix(violet, rose, k), t.y.step(.5).oneMinus().mul(.6)) as any).mul((nits as any)(t.x.mul(t.x).mul(U.night).mul(620)));
    mesh = new THREE.Mesh(g, m); mesh.name = 'bridge lights'; mesh.layers.set(LAYER.main); mesh.matrixAutoUpdate = false; mesh.updateMatrixWorld(); mesh.visible = false; ctx.scene.add(mesh);
  },
  update() { if (mesh) mesh.visible = (U.night.value as number) > .08; } };
