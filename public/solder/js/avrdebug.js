// What the debugger needs to know about a compiled sketch, read from its ELF file: the line
// table, functions, global variables and stack variables (DWARF 2 to 4, as avr-gcc writes it).
// A classic script (globalThis.avrDebugInfo): the compiler worker loads it, and so does the server.
(() => {
  const td = new TextDecoder();
  class Reader {
    constructor(u8, pos = 0, end = u8.length) { this.u8 = u8; this.dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); this.pos = pos; this.end = end; }
    u1() { return this.u8[this.pos++]; }
    s1() { const v = this.u1(); return v > 127 ? v - 256 : v; }
    u2() { const v = this.dv.getUint16(this.pos, true); this.pos += 2; return v; }
    u4() { const v = this.dv.getUint32(this.pos, true); this.pos += 4; return v; }
    un(n) { let v = 0; for (let i = 0; i < n; i++) v += this.u1() * 2 ** (8 * i); return v; }
    uleb() { let v = 0, s = 0, b; do { b = this.u1(); v += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return v; }
    sleb() { let v = 0, s = 0, b; do { b = this.u1(); v += (b & 0x7f) * 2 ** s; s += 7; } while (b & 0x80); return b & 0x40 ? v - 2 ** s : v; }
    str() { const a = this.pos; while (this.u8[this.pos]) this.pos++; return td.decode(this.u8.subarray(a, this.pos++)); }
    bytes(n) { const b = this.u8.subarray(this.pos, this.pos + n); this.pos += n; return b; }
  }

  function readElf(u8) {
    const r = new Reader(u8), dv = r.dv;
    const shoff = dv.getUint32(32, true), es = dv.getUint16(46, true), n = dv.getUint16(48, true), si = dv.getUint16(50, true);
    const secs = [];
    for (let i = 0; i < n; i++) { const o = shoff + i * es, f = (k) => dv.getUint32(o + k * 4, true); secs.push({ nameOff: f(0), type: f(1), flags: f(2), addr: f(3), off: f(4), size: f(5), link: f(6) }); }
    const cstr = (o) => { r.pos = o; return r.str(); };
    for (const s of secs) { s.name = cstr(secs[si].off + s.nameOff); s.data = s.type === 8 ? new Uint8Array() : u8.subarray(s.off, s.off + s.size); }
    const symbols = [], st = secs.find((s) => s.type === 2);
    if (st) for (let o = st.off; o < st.off + st.size; o += 16) {
      const info = u8[o + 12];
      symbols.push({ name: cstr(secs[st.link].off + dv.getUint32(o, true)), value: dv.getUint32(o + 4, true), size: dv.getUint32(o + 8, true), type: info & 15, bind: info >> 4, sec: secs[dv.getUint16(o + 14, true)] });
    }
    return { sec: (name) => secs.find((s) => s.name === name)?.data || new Uint8Array(), symbols };
  }

  // ---------- line table ----------
  function lineRows(data) {
    const rows = [], r = new Reader(data);
    while (r.pos < data.length) {
      const len = r.u4(), end = r.pos + len, version = r.u2(), hlen = r.u4(), prog = r.pos + hlen;
      const minInst = r.u1(); if (version >= 4) r.u1();
      r.u1(); const base = r.s1(), range = r.u1(), opBase = r.u1();
      const lens = [0]; for (let i = 1; i < opBase; i++) lens.push(r.u1());
      while (r.u8[r.pos]) r.str(); r.pos++;
      const files = [''];
      while (r.u8[r.pos]) { files.push(r.str()); r.uleb(); r.uleb(); r.uleb(); } r.pos++;
      r.pos = prog;
      let addr = 0, file = 1, line = 1;
      const row = (endSeq) => rows.push({ addr, file: files[file] || '', line, end: endSeq });
      while (r.pos < end) {
        const op = r.u1();
        if (op >= opBase) { const a = op - opBase; addr += Math.floor(a / range) * minInst; line += base + (a % range); row(); continue; }
        if (op === 0) {
          const n = r.uleb(), next = r.pos + n, x = r.u1();
          if (x === 1) { row(true); addr = 0; file = 1; line = 1; } else if (x === 2) addr = r.un(n - 1); else if (x === 3) { files.push(r.str()); }
          r.pos = next;
        } else if (op === 1) row();
        else if (op === 2) addr += r.uleb() * minInst;
        else if (op === 3) line += r.sleb();
        else if (op === 4) file = r.uleb();
        else if (op === 8) addr += Math.floor((255 - opBase) / range) * minInst;
        else if (op === 9) addr += r.u2();
        else for (let i = 0; i < lens[op]; i++) r.uleb();
      }
      r.pos = end;
    }
    return rows;
  }

  // ---------- debugging entries ----------
  const TAG = { 0x01: 'array', 0x02: 'class', 0x04: 'enumeration', 0x05: 'param', 0x0b: 'block', 0x0f: 'pointer', 0x10: 'reference', 0x13: 'structure', 0x15: 'subroutine', 0x16: 'typedef', 0x17: 'union', 0x21: 'subrange', 0x24: 'base', 0x26: 'const', 0x2e: 'subprogram', 0x34: 'variable', 0x35: 'volatile', 0x42: 'rvalue_reference' };
  const AT = { 0x02: 'loc', 0x03: 'name', 0x0b: 'size', 0x11: 'low', 0x12: 'high', 0x2f: 'upper', 0x31: 'origin', 0x37: 'count', 0x3e: 'enc', 0x47: 'spec', 0x49: 'type' };
  function readDies(info, abbrev, strs) {
    const dies = new Map(), r = new Reader(info), sr = new Reader(strs);
    const tables = new Map();
    const abbrevs = (off) => {
      if (tables.has(off)) return tables.get(off);
      const t = new Map(), a = new Reader(abbrev, off);
      for (let code; a.pos < abbrev.length && (code = a.uleb());) {
        const e = { tag: a.uleb(), kids: a.u1(), attrs: [] };
        for (;;) { const n = a.uleb(), f = a.uleb(); if (!n && !f) break; e.attrs.push([n, f]); }
        t.set(code, e);
      }
      tables.set(off, t); return t;
    };
    while (r.pos < info.length) {
      const cu = r.pos, len = r.u4(), end = r.pos + len, version = r.u2(), table = abbrevs(r.u4()), asz = r.u1();
      const form = (f) => {
        switch (f) {
          case 0x01: return r.un(asz);
          case 0x03: return r.bytes(r.u2()); case 0x04: return r.bytes(r.u4()); case 0x0a: return r.bytes(r.u1()); case 0x09: case 0x18: return r.bytes(r.uleb());
          case 0x05: return r.u2(); case 0x06: return r.u4(); case 0x07: return r.un(8); case 0x0b: return r.u1(); case 0x0c: return r.u1();
          case 0x08: return r.str(); case 0x0e: sr.pos = r.u4(); return sr.str();
          case 0x0d: return r.sleb(); case 0x0f: return r.uleb(); case 0x17: return r.u4(); case 0x19: return 1;
          case 0x10: return version <= 2 ? r.un(asz) : r.u4();
          case 0x11: return cu + r.u1(); case 0x12: return cu + r.u2(); case 0x13: return cu + r.u4(); case 0x14: return cu + r.un(8); case 0x15: return cu + r.uleb();
          case 0x20: return r.un(8); case 0x16: return form(r.uleb());
          default: throw new Error(`debug info form 0x${f.toString(16)}`);
        }
      };
      let depth = 0;
      while (r.pos < end) {
        const off = r.pos, code = r.uleb();
        if (!code) { depth--; continue; }
        const a = table.get(code), d = { off, depth, tag: TAG[a.tag] || '', at: {} };
        for (const [n, f] of a.attrs) { const v = form(f), k = AT[n]; if (k) { d.at[k] = v; if (k === 'high') d.highRel = f !== 0x01; } }
        dies.set(off, d);
        if (a.kids) depth++;
      }
      r.pos = end;
    }
    return dies;
  }

  // ---------- C++ symbol names ----------
  const BUILTIN = { v: 'void', w: 'wchar_t', b: 'bool', c: 'char', a: 'signed char', h: 'unsigned char', s: 'short', t: 'unsigned short', i: 'int', j: 'unsigned int', l: 'long', m: 'unsigned long', x: 'long long', y: 'unsigned long long', f: 'float', d: 'double', e: 'long double', z: '...' };
  const OPS = { nw: ' new', na: ' new[]', dl: ' delete', da: ' delete[]', ps: '+', ng: '-', ad: '&', de: '*', co: '~', pl: '+', mi: '-', ml: '*', dv: '/', rm: '%', an: '&', or: '|', eo: '^', aS: '=', pL: '+=', mI: '-=', mL: '*=', dV: '/=', rM: '%=', aN: '&=', oR: '|=', eO: '^=', ls: '<<', rs: '>>', lS: '<<=', rS: '>>=', eq: '==', ne: '!=', lt: '<', gt: '>', le: '<=', ge: '>=', nt: '!', aa: '&&', oo: '||', pp: '++', mm: '--', cl: '()', ix: '[]', pt: '->', cm: ',' };
  function demangle(sym) {
    if (!sym.startsWith('_Z')) return sym;
    let p = 2; const s = sym, subs = []; let tmpl = [];
    const bad = () => { throw 0; };
    const eat = (c) => (s.startsWith(c, p) ? ((p += c.length), true) : false);
    const num = () => { const m = /^\d+/.exec(s.slice(p, p + 8)); if (!m) bad(); p += m[0].length; return +m[0]; };
    const seq = () => { if (eat('_')) return 0; const m = /^([0-9A-Z]+)_/.exec(s.slice(p, p + 8)); if (!m) bad(); p += m[0].length; return parseInt(m[1], 36) + 1; };
    const source = () => { const n = num(), t = s.slice(p, p + n); p += n; return t.startsWith('_GLOBAL__N') ? '(anonymous namespace)' : t; };
    const targs = () => {
      const out = []; if (!eat('I')) bad();
      while (!eat('E')) {
        if (eat('L')) { const t = type(); const neg = eat('n') ? '-' : ''; const m = /^(\w*?)E/.exec(s.slice(p)); if (!m) bad(); p += m[0].length; const v = neg + m[1]; out.push(t === 'bool' ? (v === '1' ? 'true' : 'false') : t === 'int' ? v : t === 'unsigned int' ? `${v}u` : t === 'long' ? `${v}l` : t === 'unsigned long' ? `${v}ul` : `(${t})${v}`); }
        else if (eat('J')) { while (!eat('E')) out.push(type()); } else out.push(type());
      }
      tmpl = out; return `<${out.join(', ')}${/>$/.test(out.at(-1) || '') ? ' ' : ''}>`;
    };
    const unq = (last) => {
      if (/\d/.test(s[p])) return source();
      if (/^C[123]/.test(s.slice(p))) { p += 2; return last; }
      if (/^D[0125]/.test(s.slice(p))) { p += 2; return `~${last}`; }
      if (eat('L')) return source();
      const o = OPS[s.slice(p, p + 2)]; if (o) { p += 2; return `operator${o}`; }
      if (eat('cv')) return `operator ${type()}`;
      return bad();
    };
    const sub = () => { if (eat('t')) return 'std'; const i = seq(); return subs[i] ?? bad(); };
    let isTmpl = false, ctor = false;
    const name = (asType) => {
      isTmpl = false; ctor = false;
      if (eat('N')) {
        const cv = /^[rVK]*/.exec(s.slice(p))[0]; p += cv.length;
        let q = '', last = '';
        while (!eat('E')) {
          if (eat('S')) { q = sub(); last = q.replace(/<.*$/, '').split('::').pop(); isTmpl = false; continue; }
          if (s[p] === 'I') { q += targs(); isTmpl = true; if (s[p] !== 'E' || asType) subs.push(q); continue; }
          ctor = /^[CD][0-5]/.test(s.slice(p));
          const u = unq(last); last = ctor ? last : u; q = q ? `${q}::${u}` : u; isTmpl = false;
          if (s[p] !== 'E' || asType) subs.push(q);
        }
        return { q, cv: cv.includes('K') ? ' const' : '' };
      }
      let q;
      if (s[p] === 'S' && s[p + 1] !== 't') { p++; q = sub(); } else { if (eat('St')) q = `std::${unq('')}`; else q = unq(''); if (s[p] === 'I' || asType) subs.push(q); }
      if (s[p] === 'I') { q += targs(); isTmpl = true; if (asType) subs.push(q); }
      return { q, cv: '' };
    };
    const type = () => {
      const c = s[p];
      if (BUILTIN[c]) { p++; return BUILTIN[c]; }
      let t;
      if (c === 'P') { p++; const x = type(); t = / \(\*\)|\)$/.test(x) && x.includes(' (') ? x.replace(' (', ' (*)(').replace('(*)(*)', '(**)') : `${x}*`; subs.push(t); return t; }
      if (c === 'R') { p++; t = `${type()}&`; subs.push(t); return t; }
      if (c === 'O') { p++; t = `${type()}&&`; subs.push(t); return t; }
      if (c === 'K') { p++; t = `${type()} const`; subs.push(t); return t; }
      if (c === 'V') { p++; t = `${type()} volatile`; subs.push(t); return t; }
      if (c === 'F') { p++; eat('Y'); const ret = type(), a = []; while (!eat('E')) a.push(type()); t = `${ret} (${a.length === 1 && a[0] === 'void' ? '' : a.join(', ')})`; subs.push(t); return t; }
      if (c === 'A') { p++; const n = num(); if (!eat('_')) bad(); t = `${type()} [${n}]`; subs.push(t); return t; }
      if (c === 'T') { p++; t = tmpl[seq()] ?? bad(); subs.push(t); return t; }
      if (eat('Dn')) return 'decltype(nullptr)';
      if (c === 'S' && s[p + 1] !== 't') { p++; t = sub(); if (s[p] === 'I') { t += targs(); subs.push(t); } return t; }
      const keep = isTmpl, kc = ctor; t = name(true).q; isTmpl = keep; ctor = kc; return t;
    };
    const entity = () => {
      for (const [k, v] of [['TV', 'vtable for '], ['TI', 'typeinfo for '], ['TS', 'typeinfo name for '], ['GV', 'guard variable for ']]) if (eat(k)) return v + (k === 'GV' ? name().q : type());
      if (eat('Th')) { eat('n'); num(); eat('_'); return `non-virtual thunk to ${entity()}`; }
      if (eat('Z')) { const f = entity(); if (!eat('E')) bad(); if (eat('s')) return f; const n = name().q; return `${f}::${n}`; }
      const n = name(); if (p >= s.length || s[p] === 'E' || s[p] === '.') return n.q;
      let ret = ''; if (isTmpl && !ctor) { ret = `${type()} `; }
      const a = []; while (p < s.length && s[p] !== 'E' && s[p] !== '.') a.push(type());
      return `${ret}${n.q}(${a.length === 1 && a[0] === 'void' ? '' : a.join(', ')})${n.cv}`;
    };
    try { const n = entity(); return p < s.length ? `${n} [clone ${s.slice(p)}]` : n; } catch { const m = /^_ZN?K?(.*)$/.exec(sym), out = []; let t = m ? m[1] : ''; for (let d; (d = /^(\d+)/.exec(t));) { out.push(t.substr(d[0].length, +d[1])); t = t.slice(d[0].length + +d[1]); } return out.length ? out.join('::') : sym; }
  }

  /** files: the sketch's own file names. Everything else (core, libraries) is left out of the lines. */
  function avrDebugInfo(elf, files) {
    const { sec, symbols } = readElf(elf), own = new Set(files);
    const lines = [];
    for (const r of lineRows(sec('.debug_line'))) { const f = own.has(r.file) ? r.file : r.file.split('/').pop(); if (!r.end && own.has(f)) lines.push([r.addr, f, r.line]); }
    const functions = symbols.filter((s) => s.sec && s.sec.flags & 4 && s.type !== 3 && s.type !== 4 && s.value < 0x800000 && s.name)
      .sort((a, b) => a.value - b.value || (a.name < b.name ? -1 : 1)).map((s) => ({ addr: s.value, size: s.size, name: demangle(s.name) }));
    const dies = readDies(sec('.debug_info'), sec('.debug_abbrev'), sec('.debug_str')), all = [...dies.values()];
    const ENC = { 2: 'bool', 4: 'float', 5: 'signed', 6: 'signed_char', 7: 'unsigned', 8: 'unsigned_char' };
    const nameOf = (d, n = 0) => (!d || n > 4 ? '' : d.at.name || nameOf(dies.get(d.at.spec ?? d.at.origin), n + 1));
    const typeOf = (off, depth = 0) => {
      const d = dies.get(off);
      if (!d || depth > 12) return { name: '?', size: 0, kind: 'bytes' };
      if (['typedef', 'const', 'volatile'].includes(d.tag)) { const t = typeOf(d.at.type, depth + 1); return { ...t, name: d.tag === 'typedef' ? d.at.name : t.name }; }
      if (d.tag === 'base') return { name: d.at.name, size: d.at.size, kind: ENC[d.at.enc] || 'unsigned' };
      if (['pointer', 'reference', 'rvalue_reference'].includes(d.tag)) return { name: 'pointer', size: 2, kind: 'pointer' };
      if (d.tag === 'enumeration') return { name: d.at.name || 'enum', size: d.at.size || 2, kind: 'signed' };
      if (d.tag === 'array') {
        const el = typeOf(d.at.type, depth + 1), dims = [];
        for (let i = all.indexOf(d) + 1; i < all.length && all[i].depth > d.depth; i++) if (all[i].tag === 'subrange') dims.push(all[i].at.upper != null ? all[i].at.upper + 1 : all[i].at.count || 0);
        return (dims.length ? dims : [0]).reduceRight((e, count) => ({ name: e.kind === 'array' ? e.name.replace('[', `[${count}][`) : `${e.name}[${count}]`, size: e.size * count, kind: 'array', element: e, count }), el);
      }
      return { name: d.at.name || d.tag || '?', size: d.at.size || 0, kind: 'bytes' };
    };
    const vars = [], locals = [], scopes = [];
    for (const d of all) {
      scopes.length = d.depth;
      if (d.tag === 'subprogram' || d.tag === 'block') {
        const low = d.at.low ?? null, high = low == null || d.at.high == null ? null : d.highRel ? low + d.at.high : d.at.high;
        scopes[d.depth] = { low, high, fn: d.tag === 'subprogram' ? nameOf(d) : null };
        continue;
      }
      if (d.tag !== 'variable' && d.tag !== 'param') continue;
      const name = nameOf(d), loc = d.at.loc;
      if (!name || name === 'this' || !(loc instanceof Uint8Array) || !loc.length) continue;
      const t = typeOf(d.at.type ?? dies.get(d.at.spec ?? d.at.origin)?.at.type), info = { name, type: t.name, size: t.size, kind: t.kind, element: t.element, count: t.count };
      if (!t.size) continue; // only declared here, like Serial
      const r = new Reader(loc), op = r.u1();
      if (op === 0x03) { const addr = r.un(loc.length - 1); if (addr >= 0x800100 && addr <= 0x80ffff && !name.startsWith('_')) vars.push({ ...info, addr: addr - 0x800000 }); continue; }
      const at = [...scopes].reverse(), scope = at.find((x) => x && x.low != null), fn = at.find((x) => x && x.fn)?.fn;
      if (op === 0x8c && scope?.low) locals.push({ ...info, offset: r.sleb(), low: scope.low, high: scope.high, fn, param: d.tag === 'param' });
    }
    return { lines, functions, vars, locals };
  }
  globalThis.avrDebugInfo = avrDebugInfo;
  globalThis.avrDebugInfo.demangle = demangle;
})();
