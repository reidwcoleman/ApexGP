/** The build's last step for Biscayne (a plugin of vite.config.ts): the small files of dist/biscayne go into packs, the pieces of the map nobody reads are left out. See src/biscayne/packs.ts
 *  By hand: node tools/biscayne/packs.mjs <folder with biscayne's files>   (changes that folder: only ever a copy) */
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto';
/** the cars that stand in the streets at the start; must be the same as FIRST in src/biscayne/cars/fleet.ts */
export const FIRST_CARS = 'sedan cuv compact cuv2 cuv3 saloon crossover electric pickup taxi classic59 scooter'.split(' ');
/** [name, needed before the first frame, which files]; the first rule that fits takes the file. What fits none stays a file of its own (workers and <img> fetch those) */
const RULES = [
  ['map', true, /^(geo\/(map\.json|water\.json|net\.binz|things\.binz|buildings\.binz|skyvis\.webp|aerial_0\.webp)|life\/gear\.binz)$/],
  ['ground', true, /^ground\/(far\.binz|(s|n)_0\.webp|water\.webp|foam\.webp|.*\.json)$/],
  ['trees0', false, /^props\/plants0\.binz$/], ['props', true, /^props\/(?!leaf|bark|far\.webp)/], ['leaves', true, /^props\//], ['walls', true, /^facade\/(n\d+|rooms)\.webp$/], ['ground2', false, /^ground\/(s|n|d|dn)_/], ['walls2', false, /^facade\/[am]\d/],
  ['cars', true, new RegExp(`^cars/(people\\.binz|cabin\\.binz|f_(${FIRST_CARS.join('|')})\\.binz)$`)], ['cars2', false, /^cars\/f_/],
  ['people', true, /^people\/(people|clips)\.binz$/], ['clothes', false, /^people\/t\/.*_(b|x)c\.webp$/], ['faces', false, /^people\/t\/.*(_hc|_k|_ka)\.webp$/], ['weave', false, /^people\/t\/.*n\.webp$/], ['gloss', false, /^people\/t\//],
];
/** made on the way and never read by the game */ const UNUSED = /^geo\/aer_.*\.webp$/;
export function pack(root) {
  const files = []; const walk = (d) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) e.isDirectory() ? walk(d + e.name + '/') : files.push(d + e.name); }; walk(''); const sort = new Map(), index = { packs: [], files: {} }; let kept = 0, cut = 0;
  for (const f of files.sort()) { if (UNUSED.test(f)) { cut += fs.statSync(path.join(root, f)).size; fs.rmSync(path.join(root, f)); continue; } const r = RULES.find((r) => r[2].test(f)); if (r) (sort.get(r[0]) ?? sort.set(r[0], []).get(r[0])).push(f); else kept++; }
  fs.mkdirSync(path.join(root, 'packs'), { recursive: true });
  for (const [name, first] of RULES) { const l = sort.get(name); if (!l) continue; const list = {}, parts = []; let at = 0; for (const f of l) { const b = fs.readFileSync(path.join(root, f)); list[f] = [at, b.length]; parts.push(b); at += b.length; } const h = Buffer.from(JSON.stringify(list)), top = Buffer.alloc(8); top.write('PK01', 0, 'latin1'); top.writeUInt32LE(h.length, 4); const all = Buffer.concat([top, h, ...parts]), file = `${name}.${createHash('sha1').update(all).digest('hex').slice(0, 8)}.pack`; if (all.length > 48e6) throw new Error(`Biscayne: pack ${name} is ${all.length} bytes, GitHub takes 50 MB at most`); fs.writeFileSync(path.join(root, 'packs', file), all); for (const f of l) { index.files[f] = index.packs.length; fs.rmSync(path.join(root, f)); } index.packs.push({ file, size: all.length, ...(first ? { first: true } : {}) }); }
  fs.writeFileSync(path.join(root, 'packs/index.json'), JSON.stringify(index)); return { packs: index.packs, kept, cut };
}
export const biscaynePacks = () => { let out = 'dist'; return { name: 'biscayne-packs', apply: 'build', configResolved(c) { out = path.resolve(c.root, c.build.outDir); }, closeBundle() { const d = path.join(out, 'biscayne'); if (!fs.existsSync(path.join(d, 'geo'))) return; const r = pack(d); console.log(`Biscayne: ${r.packs.length} packs, ${(r.packs.reduce((a, p) => a + (p.first ? p.size : 0), 0) / 1e6).toFixed(1)} MB of them before the first frame; ${r.kept} files on their own; ${(r.cut / 1e6).toFixed(1)} MB nobody reads left out`); } }; };
if (process.argv[1]?.endsWith('packs.mjs') && process.argv[2]) { const r = pack(process.argv[2]); for (const p of r.packs) console.log((p.size / 1e6).toFixed(2).padStart(7), p.first ? 'first' : 'later', p.file); console.log(`${r.kept} files on their own, ${(r.cut / 1e6).toFixed(1)} MB left out`); }
