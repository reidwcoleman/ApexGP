/** Pictures of the house in its own metres.  heavy.sh gpu node tools/biscayne/house_look.mjs out.jpg "query" '[["name or js", x,y,z, lookx,looky,lookz, fov, ms], ...]'   an entry may also be [js, ms] */
import { execFileSync } from 'node:child_process';
const [out, q, seq] = process.argv.slice(2), H = `BB.H=(x,y,z,a,b,c,f)=>{const w=BB.ctx.sys.house.world;BB.cam(...w(x,y,z),...w(a,b,c),f)};1`;
const l = [[H + ';0', 10], ...(0, eval)(seq).map((e) => (typeof e[0] === 'number' ? [`BB.H(${e.slice(0, 7).join(',')})`, e[7] ?? 1800] : e))];
try { console.log(execFileSync('node', ['tools/biscayne/view.mjs', q, out, JSON.stringify(l)], { env: { SIZE: '1600x900', MAX: '110', READY: '80', KEEP: '1', ...process.env }, encoding: 'utf8' })); } catch (e) { console.log(e.stdout); }
