// tools/yield/beams.wat -> src/yield/sim/kernel.ts   (needs the wabt package: node tools/yield/wat.mjs <folder with node_modules/wabt>)
import fs from 'node:fs'; import { createRequire } from 'node:module'; const wabt = await createRequire(process.argv[2] + '/x.js')('wabt')(), m = wabt.parseWat('beams.wat', fs.readFileSync(new URL('beams.wat', import.meta.url), 'utf8'), { simd: true }); m.validate(); const b = Buffer.from(m.toBinary({}).buffer); console.log(b.length, 'bytes')
fs.writeFileSync(new URL('../../src/yield/sim/kernel.ts', import.meta.url), `/** The beam loop in WebAssembly (made from tools/yield/beams.wat by tools/yield/wat.mjs). Every body has a memory of its own. */
const CODE = '${b.toString('base64')}'
let mod: WebAssembly.Module | null | undefined
export function kernel(sz: number[], y: (e: number, fe: number) => boolean): { buf: ArrayBuffer; run(two: number, nb: number): void } | null {
  if (mod === undefined) { try { const s = atob(CODE), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); mod = new WebAssembly.Module(a) } catch { mod = null } } if (!mod) return null
  const m = new WebAssembly.Memory({ initial: Math.ceil(sz.reduce((a, c) => a + c, 0) / 65536) }), x = new WebAssembly.Instance(mod, { e: { m, y: (e: number, fe: number) => y(e, fe) ? 1 : 0 } }).exports as any, v = sz[0], f = v + sz[1], q = f + sz[2], ij = q + sz[3]
  return { buf: m.buffer, run(two, nb) { x.pull(two, 0, v, f, q, ij); x.push(two, nb, 0, v, f, q + two * 32, ij + two * 8) } }
}
`)
