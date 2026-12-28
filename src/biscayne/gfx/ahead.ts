/** Programs for the graphics chip are what a first visit waits for: about 110 of them, each .7 to 1.5 s of work for the driver, which takes three or four at a time (whoever has been here before finds them in the browser's cache).
 *  Here stands in which order they go to the driver.
 *  (1) What is asked for while the game loads goes at once, beside downloading and unpacking, but never more than AT_ONCE: whatever the browser itself has to build in between (a small program for the page, for copying a picture) waits behind all that lie at the driver, and page and chip stand still so long. With fifty in line that was nine seconds.
 *  (2) The same program wanted twice (front and back of a see-through thing), or the same lighting with other corners (another mesh with the same material), waits for the first instead of being built twice side by side: the driver then has the dear half already.
 *  (3) What only an accident brings (blood, fire, wreckage, what stands behind a lost bumper, skid marks: nothing of it can be seen before) is built once the first picture stands, two at a time. */
export const LATER = /^renderPipeline_(blood\.|crash\.|car\.(piece|debris|guts)|fleet\.guts|skid marks)/; /** What cannot be in the first picture at all, neither its program nor the working out of it (some 40 ms of the page each): the crossfade between two levels of detail (nothing changes its level behind the loading picture; until `fading` of real.ts says true a change waits or goes hard), and the things above. `spare()` brings them back right after the start, crossfades first */
export const HOLD = /^(blood\.|crash\.|car\.(piece|debris|guts)|fleet\.(guts|\df)|skid marks|building \w+Fade|play\.(start|puffs|sparks)|house\.(room|curtain|tube|glow))/, FADES = /Fade$|^fleet\.\df/; const AT_ONCE = 14;
type Job = { run: () => Promise<any>; ok: (x: any) => void; no: (e: any) => void };
export class Ahead {
  /** asked for and not there yet, without those for later */ pending = 0; /** those for later */ waiting = 0; /** of these the ones an accident needs */ wreck = 0; asked = 0; twice = 0; /** what is asked for now can wait too (`spare` in real.ts); it goes before the others in that line */ quiet = false; private quiets = 0; /** the one asked for last */ last: Promise<any> = Promise.resolve();
  private line: Job[] = []; private rest: Job[] = []; private open = 0; private restOpen = 0; private go = false; private ids = new WeakMap<object, number>(); private n = 0; private same = new Map<string, Promise<any>>();
  constructor(dev: GPUDevice) {
    const make = dev.createRenderPipelineAsync.bind(dev), id = (m: any) => { if (!m) return 0; let i = this.ids.get(m); if (!i) this.ids.set(m, i = ++this.n); return i; };
    (dev as any).createRenderPipelineAsync = (o: any) => {
      /* (three empties this object right after the call) */ const d = { ...o, vertex: { ...o.vertex }, fragment: o.fragment && { ...o.fragment }, primitive: { ...o.primitive }, multisample: { ...o.multisample }, depthStencil: o.depthStencil && { ...o.depthStencil } }, key = `${id(d.vertex.module)} ${id(d.fragment?.module)}`, half = `f${id(d.fragment?.module)}`, quiet = this.quiet, later = quiet || LATER.test(d.label ?? ''); this.asked++;
      const first = this.same.get(key) ?? this.same.get(half), put = () => new Promise<any>((ok, no) => { const j = { run: () => make(d), ok, no }; if (quiet) this.rest.splice(this.quiets++, 0, j); else (later ? this.rest : this.line).push(j); this.next(); }); if (first) this.twice++; if (later) { this.waiting++; if (!quiet) this.wreck++; }
      const p: Promise<any> = first ? first.then(put, put) : put(), end = () => { if (later) { this.waiting--; if (!quiet) this.wreck--; } for (const k of [key, half]) if (this.same.get(k) === p) this.same.delete(k); }; /* (nobody waits for one that is itself put off) */ if (!later) for (const k of [key, half]) if (!this.same.has(k)) this.same.set(k, p); p.then(end, end); this.last = p; return p; };
  }
  /** the picture stands: now those for later */ start() { this.go = true; this.next(); }
  private next() {
    while (this.open < AT_ONCE && this.line.length) { const j = this.line.shift()!; this.open++; void j.run().then(j.ok, j.no).finally(() => { this.open--; this.next(); }); }
    while (this.go && !this.line.length && this.restOpen < 2 && this.rest.length) { const j = this.rest.shift()!; if (this.quiets) this.quiets--; this.restOpen++; void j.run().then(j.ok, j.no).finally(() => { this.restOpen--; this.next(); }); }
  }
}
/** three names lists of numbers after a counter that runs through the whole program (`NodeBuffer_22747`), so the same shader had another text at every start, depending on which file came first, and a tenth to a quarter of all programs were never found in the browser's store: built anew every time. Numbered in the order in which they stand in the text they are the same each time */
export const settled = (code: string) => { const n = new Map<string, number>(); return code.replace(/\bNodeBuffer_(\d+)/g, (_, k) => { let i = n.get(k); if (i === undefined) n.set(k, i = n.size); return 'NodeBuffer_' + i; }); };
/** three writes every value it works out into a variable of the whole program (some 150 to 700 in one material). The driver then carries a pointer to each of them through every function: 5 to 12 % of its time. Those that only `main` knows become its own; the program does exactly the same */
export function homely(code: string): string {
  const at = code.indexOf('fn main('), open = code.indexOf('{', at); if (at < 0 || open < 0) return code; const head = code.slice(0, at), decl = /var<private> (\w+) : ([^;=]+);/g, n = new Map<string, number>(); for (const m of head.matchAll(decl)) n.set(m[1], 0); if (!n.size) return code;
  for (const m of head.matchAll(/[A-Za-z_]\w*/g)) { const k = n.get(m[0]); if (k !== undefined) n.set(m[0], k + 1); } let own = ''; const rest = head.replace(decl, (all, name, type) => { if (n.get(name) !== 1) return all; own += `var ${name} : ${type}; `; return ''; }); return rest + code.slice(at, open + 1) + own + code.slice(open + 1);
}
