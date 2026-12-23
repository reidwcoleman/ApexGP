import * as THREE from 'three';
import { Pool } from './pool.ts';

/**
 * The quick way to draw what stands still, for a slow processor (the lighter mode). The renderer readies a material over again for every mesh that wears
 * it: a couple of hundred times a picture. Here it readies each material once, for one mesh nobody can see, and as soon as that is drawn
 * everything else wearing the same goes to the graphics chip in one run, each with nothing to say but which shape and how many.
 */
const FLOATS = 20; // a matrix and a tint, side by side
export class Slab {
  data: Float32Array;
  count = 0;
  /** filled again since the chip last had it */
  fresh = false;
  buf: WebGLBuffer | null = null;
  held = 0;
  /** how its points are laid out, for each program that has drawn it */
  vao = new Map<WebGLProgram, WebGLVertexArrayObject>();
  geo: THREE.BufferGeometry;
  constructor(geo: THREE.BufferGeometry, cap: number) { this.geo = geo; this.data = new Float32Array(cap * FLOATS); }
  /** a whole square's worth at once */
  lay(k: number, block: Float32Array) {
    const o = k * FLOATS;
    if (o + block.length > this.data.length) { const n = new Float32Array(Math.max(this.data.length * 2, o + block.length)); n.set(this.data); this.data = n; }
    this.data.set(block, o);
  }
  put(k: number, m: Float32Array, t: number[]): void {
    const d = this.data;
    let o = k * FLOATS;
    if (o + FLOATS > d.length) { const n = new Float32Array(d.length * 2); n.set(d); this.data = n; return this.put(k, m, t); }
    for (let i = 0; i < 16; i++) d[o++] = m[i];
    d[o] = t[0]; d[o + 1] = t[1]; d[o + 2] = t[2]; d[o + 3] = t[3];
  }
}
interface Host {
  mesh: THREE.InstancedMesh; mat: THREE.Material; list: Slab[];
  /** odd things that wear it too, each a mesh of its own that moves as it likes: loot, chests, what's in people's hands */
  loose: Set<THREE.Mesh>; by: Map<THREE.BufferGeometry, Slab>;
}
const ASIDE = 7, WHITE = [1, 1, 1, 1];
export class Swift {
  private hosts = new Map<THREE.Material, Host>();
  private at = new WeakMap<THREE.BufferAttribute, WebGLBuffer>();
  private scene: THREE.Object3D;
  private rounds = 0;
  constructor(scene: THREE.Object3D) { this.scene = scene; }
  slab(geo: THREE.BufferGeometry, mat: THREE.Material, cap: number): Slab {
    const s = new Slab(geo, cap);
    this.host(mat).list.push(s);
    return s;
  }
  drop(s: Slab, mat: THREE.Material) {
    const l = this.host(mat).list, i = l.indexOf(s);
    if (i >= 0) l.splice(i, 1);
  }
  private host(mat: THREE.Material): Host {
    let h = this.hosts.get(mat);
    if (h) return h;
    // three points in one place: it covers nothing, but the renderer must ready the material for it all the same
    const g = new THREE.BufferGeometry(), f = (n: number, k: number) => new THREE.BufferAttribute(new Float32Array(n * k), k);
    for (const [k, n] of [['position', 3], ['normal', 3], ['uv', 2], ['aCol', 4], ['aMat', 4]] as const) g.setAttribute(k, f(3, n));
    g.setAttribute('iTint', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1, 1]), 4));
    g.setIndex([0, 1, 2]);
    const mesh = new THREE.InstancedMesh(g, mat, 1);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.setMatrixAt(0, new THREE.Matrix4());
    this.hosts.set(mat, (h = { mesh, mat, list: [], loose: new Set(), by: new Map() }));
    const host = h;
    mesh.onBeforeRender = (_r, _s, cam) => this.gather(host, cam);
    mesh.onAfterRender = (r) => this.run(r as THREE.WebGLRenderer, host);
    this.scene.add(mesh);
    return h;
  }
  private played: [Host, Slab][] = [];
  /** behind the loading screen: every way a shape is packed drawn once in everything that's worn, as a thing of no size */
  rehearse(on = true, mats: THREE.Material[] = []) {
    if (!on) { for (const [h, s] of this.played) h.list.splice(h.list.indexOf(s), 1); this.played = []; return; }
    for (const m of mats) this.host(m);
    const kinds = new Map<string, THREE.BufferGeometry>(), all = [...this.hosts.values()];
    for (const h of all) for (const s of h.list) {
      const k = Object.entries(s.geo.attributes).map(([n, a]) => n + (a as THREE.BufferAttribute).array.constructor.name + (a as THREE.BufferAttribute).itemSize).sort().join();
      if (!kinds.has(k)) kinds.set(k, s.geo);
    }
    for (const h of all) for (const g of kinds.values()) { const s = new Slab(g, 1); (s.count = 1), (s.fresh = true); h.list.push(s); this.played.push([h, s]); }
  }
  /** before each picture: who has anything to show, and what they're wearing */
  ready() {
    for (const h of this.hosts.values()) {
      h.mesh.visible = h.list.length > 0;
      h.mesh.material = Pool.wear.get(h.mat) ?? h.mat;
    }
  }
  /** now and then: any single mesh that wears a material of ours is taken off the renderer's hands (until then it draws it as ever) */
  sweep(scene: THREE.Object3D) {
    const go = (o: THREE.Object3D) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as { isInstancedMesh?: boolean }).isInstancedMesh && !(m as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh && m.layers.mask === 1 && m.geometry.index && !m.renderOrder) {
        const h = this.hosts.get(m.material as THREE.Material);
        if (h) h.loose.add(m), m.layers.set(ASIDE);
      }
      for (const c of o.children) if (!(c as THREE.Bone).isBone) go(c);
    };
    go(scene);
    for (const h of this.hosts.values()) for (const m of h.loose) {
      let top: THREE.Object3D = m;
      while (top.parent) top = top.parent;
      if (top !== scene || m.material !== h.mat) h.loose.delete(m), m.layers.set(0);
    }
    // shapes nobody wears any more (a kite goes with its owner) are let go
    if (++this.rounds % 30 === 0) for (const h of this.hosts.values()) {
      const worn = new Set<THREE.BufferGeometry>();
      for (const m of h.loose) worn.add(m.geometry);
      for (const [g, s] of h.by) if (!worn.has(g)) h.by.delete(g), h.list.splice(h.list.indexOf(s), 1);
    }
  }
  /** (the scene has just been told where everything is) */
  private gather(h: Host, cam: THREE.Camera) {
    if (!h.loose.size) return;
    for (const s of h.by.values()) s.count = 0;
    const e = cam.matrixWorld.elements;
    for (const m of h.loose) {
      let o: THREE.Object3D | null = m, top = m as THREE.Object3D;
      while (o && o.visible) (top = o), (o = o.parent);
      if (o || top !== this.scene) continue;
      const w = m.matrixWorld.elements, g = m.geometry, b = (g.boundingSphere ?? (g.computeBoundingSphere(), g.boundingSphere))!, reach = (b.radius + b.center.length()) * 2;
      // (behind the eye)
      if ((w[12] - e[12]) * e[8] + (w[13] - e[13]) * e[9] + (w[14] - e[14]) * e[10] > reach) continue;
      let s = h.by.get(g);
      if (!s) h.by.set(g, (s = new Slab(g, 4))), h.list.push(s);
      s.put(s.count++, w as unknown as Float32Array, WHITE);
      s.fresh = true;
    }
  }
  private run(r: THREE.WebGLRenderer, h: Host) {
    const gl = r.getContext() as WebGL2RenderingContext, P = (r as unknown as { properties: { get(m: unknown): { currentProgram?: { program: WebGLProgram; getAttributes(): Record<string, { location: number }> } } } }).properties.get(h.mesh.material).currentProgram;
    if (!P) return;
    const was = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null, prog = P.program;
    for (const s of h.list) {
      if (!s.count) continue;
      if (s.fresh || !s.buf) this.fill(gl, s);
      let v = s.vao.get(prog);
      if (!v) s.vao.set(prog, (v = this.lay(gl, s, P.getAttributes())));
      gl.bindVertexArray(v);
      const ix = s.geo.index!, n = Math.min(ix.count, s.geo.drawRange.count), wide = ix.array instanceof Uint32Array;
      gl.drawElementsInstanced(gl.TRIANGLES, n, wide ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0, s.count);
      r.info.render.calls++;
      r.info.render.triangles += (n / 3) * s.count;
    }
    if (this.hosts.size && h.mat === this.hosts.keys().next().value) this.stock(gl);
    gl.bindVertexArray(was);
  }
  /** how many shapes to hand the chip in each picture, ahead of their being wanted: a new place then has nothing to send but where things stand */
  ahead = 1;
  private stocked: { list: Slab[]; n: number }[] = [];
  private stock(gl: WebGL2RenderingContext) {
    if (this.stocked.length !== this.hosts.size) this.stocked = [...this.hosts.values()].map((h) => ({ list: h.list, n: 0 }));
    let k = this.ahead;
    for (const q of this.stocked) while (k > 0 && q.n < q.list.length) {
      const g = q.list[q.n++].geo;
      if (this.at.has(g.index as THREE.BufferAttribute)) continue;
      gl.bindVertexArray(null);
      for (const a of Object.values(g.attributes)) if (!(a as unknown as { isInstancedBufferAttribute?: boolean }).isInstancedBufferAttribute) this.buffer(gl, a as THREE.BufferAttribute, gl.ARRAY_BUFFER);
      this.buffer(gl, g.index as THREE.BufferAttribute, gl.ELEMENT_ARRAY_BUFFER);
      k--;
    }
  }
  private fill(gl: WebGL2RenderingContext, s: Slab) {
    s.fresh = false;
    s.buf ??= gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
    if (s.held !== s.data.length) gl.bufferData(gl.ARRAY_BUFFER, s.data, gl.DYNAMIC_DRAW), (s.held = s.data.length);
    else gl.bufferSubData(gl.ARRAY_BUFFER, 0, s.data, 0, s.count * FLOATS);
  }
  private buffer(gl: WebGL2RenderingContext, a: THREE.BufferAttribute, kind: number): WebGLBuffer {
    let b = this.at.get(a);
    if (!b) { this.at.set(a, (b = gl.createBuffer()!)); gl.bindBuffer(kind, b); gl.bufferData(kind, a.array as Float32Array<ArrayBuffer>, gl.STATIC_DRAW); } else gl.bindBuffer(kind, b);
    return b;
  }
  private lay(gl: WebGL2RenderingContext, s: Slab, at: Record<string, { location: number }>): WebGLVertexArrayObject {
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    for (const [k, q] of Object.entries(at)) {
      if (k === 'instanceMatrix' || k === 'iTint') continue;
      const a = s.geo.getAttribute(k) as THREE.BufferAttribute | undefined;
      if (!a) { gl.disableVertexAttribArray(q.location); continue; }
      this.buffer(gl, a, gl.ARRAY_BUFFER);
      const T = a.array, t = (a as unknown as { isFloat16BufferAttribute?: boolean }).isFloat16BufferAttribute ? gl.HALF_FLOAT : T instanceof Float32Array ? gl.FLOAT : T instanceof Uint8Array ? gl.UNSIGNED_BYTE : T instanceof Int8Array ? gl.BYTE : T instanceof Uint16Array ? gl.UNSIGNED_SHORT : T instanceof Int16Array ? gl.SHORT : gl.UNSIGNED_INT;
      gl.enableVertexAttribArray(q.location);
      gl.vertexAttribPointer(q.location, a.itemSize, t, a.normalized, 0, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
    const each = (loc: number, off: number) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, FLOATS * 4, off * 4); gl.vertexAttribDivisor(loc, 1); };
    if (at.instanceMatrix) for (let i = 0; i < 4; i++) each(at.instanceMatrix.location + i, i * 4);
    if (at.iTint) each(at.iTint.location, 16);
    this.buffer(gl, s.geo.index as THREE.BufferAttribute, gl.ELEMENT_ARRAY_BUFFER);
    return v;
  }
}
