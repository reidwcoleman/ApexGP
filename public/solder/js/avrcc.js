// The Arduino AVR compiler in the browser: avr-gcc 7.3 and binutils (the ones the Arduino IDE
// installs) as WebAssembly, with the core, headers and libraries packed by scripts/build-avr.mjs
// from the official install. UNO-class sketches build here with no server and no internet.
//
// A classic script on purpose: cc-worker.js loads it with importScripts, the Node tests with vm.
// The build follows arduino-cli's recipe without link-time optimisation (there is no linker
// plugin in WebAssembly): preprocess the .ino files, cc1plus/cc1, as, ld, objcopy.
(() => {
  const enc = new TextEncoder(), dec = new TextDecoder();

  // ---------- .ino files to one C++ file, with the prototypes the Arduino IDE adds ----------
  // Blank out comments, strings and preprocessor lines (same length, newlines kept).
  function mask(text) {
    const out = text.split('');
    const blank = (a, b) => { for (let i = a; i < b; i++) if (out[i] !== '\n') out[i] = ' '; };
    let i = 0, bol = true;
    while (i < text.length) {
      const c = text[i], d = text[i + 1];
      if (bol && c === '#') { let j = i; for (;;) { const n = text.indexOf('\n', j); if (n < 0) { j = text.length; break; } j = n; if (/\\\r?$/.test(text.slice(i, n))) { j = n + 1; continue; } break; } blank(i, j); i = j; continue; }
      if (c === '/' && d === '/') { let n = text.indexOf('\n', i); if (n < 0) n = text.length; blank(i, n); i = n; continue; }
      if (c === '/' && d === '*') { let n = text.indexOf('*/', i + 2); n = n < 0 ? text.length : n + 2; blank(i, n); i = n; continue; }
      if (c === 'R' && d === '"' && !/\w/.test(text[i - 1] || ' ')) { const m = /^R"([^(\s]{0,16})\(/.exec(text.slice(i, i + 20)); if (m) { let n = text.indexOf(`)${m[1]}"`, i); n = n < 0 ? text.length : n + m[1].length + 2; blank(i, n); out[i] = '0'; i = n; bol = false; continue; } }
      if (c === '"' || (c === "'" && !/[0-9a-fA-F]/.test(text[i - 1] || ' '))) { let j = i + 1; while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1; blank(i, j + 1); out[i] = c === '"' ? '"' : '0'; i = j + 1; bol = false; continue; }
      if (c === '\n') bol = true; else if (!/\s/.test(c)) bol = false;
      i++;
    }
    return out.join('');
  }
  const NOT_FN = new Set(['if', 'for', 'while', 'switch', 'return', 'else', 'do', 'catch', 'sizeof', 'defined', 'asm', '__asm__', 'ISR', 'SIGNAL', 'extern']);
  // Function definitions at file scope: { start (offset), line, proto }.
  function functionsIn(text) {
    const m = mask(text), found = [];
    let depth = 0, stmt = 0, paren = 0;
    for (let i = 0; i < m.length; i++) {
      const c = m[i];
      if (c === '(') paren++; else if (c === ')') paren--;
      if (paren > 0) continue;
      if (c === '{') {
        if (depth === 0) {
          const head = m.slice(stmt, i), lead = head.length - head.trimStart().length;
          const h = head.trim().replace(/^template\s*<[^{}()]*?>\s*(?=[\w:])/, '');
          const templ = h !== head.trim();
          const f = /^([\s\S]*?[\s*&>])([A-Za-z_]\w*)\s*(\([\s\S]*\))\s*(?:const|noexcept|__attribute__\s*\(\([\s\S]*\)\))?\s*$/.exec(h);
          const before = f?.[1].trim();
          if (f && before && !NOT_FN.has(f[2]) && !/^(class|struct|union|enum|typedef|namespace|using|else|do|template)\b/.test(h) && !(templ && /^(class|struct)/.test(h)) && !/::\s*$/.test(before) && !/\)\s*:(?!:)/.test(before) && !/[=;{}]/.test(h.replace(/\([\s\S]*\)/, ''))) {
            const start = stmt + lead;
            const raw = text.slice(start, i);
            const params = f[3];
            if (!params.includes('=')) { // default arguments can't be declared twice
              // the declaration itself, without comments
              const clean = maskComments(raw).replace(/\s+/g, ' ').trim();
              found.push({ start, line: text.slice(0, start).split('\n').length, proto: `${clean};` });
            }
          }
        }
        depth++;
      } else if (c === '}') { depth = Math.max(0, depth - 1); if (depth === 0) stmt = i + 1; } else if (c === ';' && depth === 0) stmt = i + 1;
    }
    return found;
  }
  function maskComments(t) { return t.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ' ').replace(/^\s*#[^\n]*$/gm, ' '); }
  /** [{ name, text }] (main .ino first) to the C++ the Arduino IDE would build. */
  function sketchToCpp(inos, active = () => true) {
    const q = (n) => `"${n.replace(/[\\"]/g, '\\$&')}"`;
    const parts = inos.map((f) => ({ ...f, text: f.text.replace(/\r\n?/g, '\n') }));
    const fns = parts.flatMap((f) => functionsIn(f.text).map((x) => ({ ...x, file: f }))).filter((x) => active(x.file.name, x.line));
    let out = '#include <Arduino.h>\n';
    const first = fns[0];
    const protos = fns.map((x) => `#line ${x.line} ${q(x.file.name)}\n${x.proto}\n`).join('');
    for (const f of parts) {
      out += `#line 1 ${q(f.name)}\n`;
      if (first && first.file === f) out += `${f.text.slice(0, first.start)}\n${protos}#line ${first.line} ${q(f.name)}\n${f.text.slice(first.start)}\n`;
      else out += `${f.text}\n`;
    }
    return out;
  }
  function includesOf(text) {
    // (comments out, but not the quotes: the names are in them)
    const t = text.replace(/\/\*[\s\S]*?\*\//g, (x) => x.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/[^\n]*/g, '$1');
    return [...t.matchAll(/^[ \t]*#[ \t]*include[ \t]*[<"]([^>"]+)[>"]/gm)].map((m) => m[1]);
  }

  class AvrCC {
    /**
     * files: { json(path) -> object, tool(name) -> { factory, module } } (both async), and optionally
     * libraries() -> installed ones (see libstore.js), getObject/putObject (a cache), progress(text).
     */
    constructor(files) { this.files = files; this.cache = new Map(); }
    json(p) { if (!this.cache.has(p)) this.cache.set(p, this.files.json(p).catch((e) => { this.cache.delete(p); throw e; })); return this.cache.get(p); }
    tool(n) { const k = `tool:${n}`; if (!this.cache.has(k)) this.cache.set(k, this.files.tool(n).catch((e) => { this.cache.delete(k); throw e; })); return this.cache.get(k); }

    /** Text to bytes, once per text: every tool run gets the same headers, and none writes to them. */
    bytes(text) {
      this.encoded ||= new Map();
      let b = this.encoded.get(text);
      if (!b) { b = enc.encode(text); if (text.length < 4096 || this.encoded.size < 20000) this.encoded.set(text, b); }
      return b;
    }

    async run(name, args, inputs, outputs) {
      const t = await this.tool(name);
      const log = [];
      let failed;
      const m = await Promise.race([
        t.factory({
          print: (s) => log.push(s), printErr: (s) => { if (!/unsupported syscall/.test(s)) log.push(s); },
          instantiateWasm: (imports, done) => { WebAssembly.instantiate(t.module, imports).then((i) => done(i), (e) => failed(e)); return {}; },
        }),
        new Promise((_, no) => { failed = no; }),
      ]);
      const dirs = new Set();
      for (const [p, data] of inputs) { const d = p.slice(0, p.lastIndexOf('/')); if (d && !dirs.has(d)) { m.FS.mkdirTree(d); dirs.add(d); } m.FS.writeFile(p, typeof data === 'string' ? this.bytes(data) : data, { canOwn: true }); }
      m.FS.mkdirTree('/w'); m.FS.chdir('/w');
      let code;
      try { code = m.callMain([...args]); } catch (e) { if (typeof e?.status === 'number') code = e.status; else { log.push(String(e?.message || e)); code = 1; } }
      const out = {};
      for (const o of outputs) { try { out[o] = m.FS.readFile(o); } catch {} }
      return { code: code || 0, log: log.join('\n'), out };
    }

    /** Which of the packed boards a full board name builds as, or null. */
    async boardFor(fqbn) {
      const idx = await this.json('index.json');
      return idx.boards.find((b) => b.fqbns.includes(fqbn)) || null;
    }

    /**
     * files: { name: text }; returns what the server's /api/compile returns, or { unsupported }
     * when it can't build this here. debugInfo: an unoptimised build with what the debugger needs;
     * debug: Optimize for Debugging; force: compile even if a library is missing (gcc says which).
     */
    async build({ files, fqbn, warnings = 'default', force = false, debugInfo = false, debug = false, level = debugInfo ? '-O0' : debug ? '-Og' : '-Os' }) {
      const t0 = Date.now();
      const idx = await this.json('index.json');
      const board = await this.boardFor(fqbn);
      if (!board) return { unsupported: `${fqbn} isn’t built in the browser` };
      const names = Object.keys(files);
      const inos = names.filter((n) => /\.(ino|pde)$/i.test(n));
      if (!inos.length) return { ok: false, seconds: 0, output: '', errors: 'The sketch needs an .ino file.', diagnostics: [] };
      const ordered = [inos[0], ...inos.slice(1).sort()];
      const inoParts = ordered.map((n) => ({ name: n, text: files[n] }));
      const [tc, hw, installed] = await Promise.all([this.json('toolchain.json'), this.json(`${board.id}/core.json`), this.files.libraries?.() || []]);

      // ---- libraries: the ones installed in this browser (compiled from source), then the packed ones
      const byName = new Map(installed.map((l) => [l.name, l])), libs = []; // { name, dir, inc, src? }
      const safe = (n) => n.replace(/[^\w.-]/g, '_'), plain = (n) => n.toLowerCase().replace(/[^a-z0-9]/g, '');
      const find = (h) => {
        const stem = plain(h.replace(/\.\w+$/, ''));
        const score = (name, arch) => (arch.includes('avr') ? 20 : !arch.length || arch.includes('*') ? 10 : 0) + (plain(name) === stem ? 5 : plain(name).startsWith(stem) || stem.startsWith(plain(name)) ? 3 : 0);
        const c = installed.filter((l) => l.headers.includes(h)).map((l) => ({ name: l.name, s: score(l.name, l.architectures) + 1 }));
        const p = idx.headers[h];
        if (p && !byName.has(p)) c.push({ name: p, s: score(p, ['avr']) });
        return c.sort((x, y) => y.s - x.s)[0]?.name || null;
      };
      const addLib = async (name) => {
        if (libs.some((l) => l.name === name)) return false;
        const k = idx.libs[name];
        let src = byName.get(name) || null;
        // a packed library was compiled against packed ones: if one of those is replaced by an
        // installed version, it is compiled from source too
        if (!src && k.deps.some((d) => byName.has(d))) src = await this.json(`lib/${k.dir}/src.json`);
        const dir = src ? safe(name) : k.dir;
        libs.push({ name, dir, src, inc: src?.base ? `/lib/${dir}/src` : `/lib/${dir}` });
        if (!src) for (const d of k.deps) await addLib(d);
        return true;
      };
      // what the compiler sees: the toolchain's, core's, pins', libraries' and sketch's files
      const view = async () => {
        const sources = new Map([...Object.entries(tc.headers), ...Object.entries(idx.core), ...Object.entries(hw.variant)]);
        for (const l of libs) {
          if (l.src) for (const [k, v] of Object.entries(l.src.code)) sources.set(`/lib/${l.dir}/${k}`, v);
          else for (const [k, v] of Object.entries(await this.json(`lib/${l.dir}/headers.json`))) sources.set(k, v);
        }
        for (const n of names) if (!/\.(ino|pde)$/i.test(n)) sources.set(`/w/${n}`, files[n]);
        const incs = ['-nostdinc', '-I', '/hw/core', '-I', hw.include, ...libs.flatMap((l) => ['-I', l.inc]), '-isystem', '/tc/gcc/include', '-isystem', '/tc/gcc/include-fixed', '-isystem', '/tc/avr/include'];
        return { sources, incs };
      };
      let env = null;
      const goneIn = (log) => /fatal error: (.+?): No such file or directory/.exec(log)?.[1];
      /** A header gcc couldn't find: add its library and say whether that's worth another go. */
      const supply = async (h) => { const n = h && find(h); if (!n || !(await addLib(n))) return false; env = await view(); return true; };

      // ---- which libraries: follow the sketch's #includes. With #if in it, preprocess, as
      // arduino-cli does, so code for other boards neither pulls in a library nor gets a prototype.
      const units = names.filter((n) => /\.(c|cpp|cc|cxx|S)$/.test(n));
      let missing = [], active;
      if (!names.some((n) => /^[ \t]*#[ \t]*if/m.test(files[n]))) {
        const own = new Set([...names, ...idx.coreHeaders]);
        for (const n of names) for (const h of includesOf(files[n])) {
          if (own.has(h) || tc.headers[`/tc/avr/include/${h}`] || tc.headers[`/tc/gcc/include/${h}`]) continue;
          const l = find(h); if (l) await addLib(l); else missing.push(h);
        }
        env = await view();
        missing = missing.filter((h) => !libs.some((l) => env.sources.has(`${l.inc}/${h}`))); // <Fonts/FreeSans9pt7b.h>
      } else {
        const scan = [['active.cpp', `#include <Arduino.h>\n${inoParts.map((f) => `#line 1 "${f.name}"\n${f.text}\n`).join('')}`], ...units.filter((n) => !/\.S$/.test(n)).map((n) => [n, files[n]])];
        env = await view();
        for (const [name, text] of scan) {
          for (let tries = 0; tries < 30; tries++) {
            const raw = new Map(env.sources); raw.set(`/w/${name}`, text);
            const r = await this.run('cc1plus', ['-E', '-quiet', ...env.incs, ...board.defines, name, ...board.target, '-std=gnu++11', '-o', '/w/scan.ii'], raw, ['/w/scan.ii']);
            const gone = goneIn(r.log);
            if (gone && (await supply(gone))) continue;
            if (gone) missing.push(gone);
            else if (!r.code && name === 'active.cpp') {
              const on = new Set(); let f = '', n = 0;
              for (const l of dec.decode(r.out['/w/scan.ii']).split('\n')) {
                const m = /^# (\d+) "([^"]*)"/.exec(l);
                if (m) { n = +m[1]; f = m[2]; continue; }
                if (l.trim()) on.add(`${f}:${n}`);
                n++;
              }
              active = (file, line) => on.has(`${file}:${line}`);
            }
            break;
          }
        }
      }
      if (missing.length && !force) return { unsupported: `needs ${missing.join(', ')}`, missing };
      for (const l of libs) if (!l.src && !idx.libs[l.name].boards.includes(board.id)) return { unsupported: `${l.name} isn’t packed for this board` };

      // ---- compiling
      const warn = { none: ['-w'], default: ['-w'], more: ['-Wall'], all: ['-Wall', '-Wextra'] }[warnings] || ['-w'];
      let log = '';
      /** One source file to its object, or null. `path` in the view (or with its own text). */
      const compileOne = async (path, obj, { text, incs = [], opt = ['-Os'], warns = ['-w'], needs } = {}) => {
        const c = /\.c$/.test(path), S = /\.S$/.test(path), asm = `${obj.replace(/\.o$/, '')}.s`;
        for (let tries = 0; ; tries++) {
          if (text != null) env.sources.set(`/w/${path}`, text);
          const flags = [...env.incs, ...incs.flatMap((i) => ['-I', i]), ...board.defines, path, ...board.target];
          const args = S ? ['-E', '-lang-asm', '-quiet', ...flags, '-fno-directives-only', '-o', asm]
            : ['-quiet', ...flags, '-quiet', '-dumpbase', path, '-auxbase-strip', obj, ...opt, ...warns, ...(c ? board.cflags : board.cxxflags), '-o', asm];
          const r = await this.run(c || S ? 'cc1' : 'cc1plus', args, env.sources, [asm]);
          const gone = r.code ? goneIn(r.log) : null;
          if (gone && tries < 30 && (await supply(gone))) { needs?.push(gone); continue; }
          if (r.log) log += `${r.log}\n`;
          if (r.code || !r.out[asm]) return { gone };
          const a = await this.run('as', [...board.asflags, '-o', obj, asm], [[asm, r.out[asm]]], [obj]);
          if (a.log) log += `${a.log}\n`;
          return { obj: a.code ? null : a.out[obj] };
        }
      };
      const main = `${inos[0]}.cpp`, linked = new Map();
      const jobs = [{ src: main, text: sketchToCpp(inoParts, active) }, ...units.map((n) => ({ src: n, text: files[n] }))];
      const opt = level === '-Os' ? ['-Os'] : ['-g', level];
      for (const u of jobs) {
        const r = await compileOne(u.src, `/w/${u.src}.o`, { text: u.text, opt, warns: warn });
        if (!r.obj) { if (r.gone && !force) return { unsupported: `needs ${r.gone}`, missing: [r.gone] }; return this.failed(log, t0, files); }
        linked.set(`/w/${u.src}.o`, r.obj);
      }
      const b64 = (x) => Uint8Array.from(atob(x), (ch) => ch.charCodeAt(0));
      const inputs = new Map(linked), libObjs = [], sketchLog = log;
      const stamps = installed.map((l) => `${l.name}:${l.stamp || l.version}`).sort().join();
      for (let i = 0; i < libs.length; i++) { // (compiling one can add another)
        const l = libs[i];
        if (!l.src) { if (idx.libs[l.name].objects) for (const [n, d] of Object.entries(await this.json(`lib/${l.dir}/${idx.libs[l.name].same?.[board.id] || board.id}.json`))) { inputs.set(`/lib/${l.dir}/${n}`, b64(d)); libObjs.push(`/lib/${l.dir}/${n}`); } continue; }
        if (l.src.precompiled) return { unsupported: `${l.name} comes precompiled` };
        const key = `1|${l.name}|${l.src.version}|${board.id}|${stamps}`;
        let built = await this.files.getObject?.(key).catch(() => null);
        if (built) { for (const h of built.needs) await supply(h); } else {
          built = { needs: [], objs: {} }; log = '';
          const incs = !l.src.base && l.src.sources.some((x) => x.startsWith('utility/')) ? [`/lib/${l.dir}/utility`] : [];
          for (const [n, f] of l.src.sources.entries()) {
            this.files.progress?.(`Compiling library ${l.name}${l.src.sources.length > 1 ? ` (${n + 1} of ${l.src.sources.length})` : ''}...`);
            const r = await compileOne(`/lib/${l.dir}/${f}`, `/w/lib.o`, { incs, needs: built.needs });
            if (!r.obj) { if (r.gone && !force) return { unsupported: `${l.name} needs ${r.gone}`, missing: [r.gone], library: l.name }; return this.failed(`${sketchLog}${log}`, t0, files); }
            built.objs[`${f}.o`] = r.obj;
          }
          await this.files.putObject?.(key, built).catch(() => {});
        }
        for (const [n, d] of Object.entries(built.objs)) { inputs.set(`/lib/${l.dir}/${n}`, d); libObjs.push(`/lib/${l.dir}/${n}`); }
      }
      log = sketchLog;

      // ---- linking
      for (const [p, d] of Object.entries(await this.json(`arch-${board.arch}.json`))) inputs.set(p, b64(d));
      for (const [p, d] of Object.entries(hw.link)) inputs.set(p, b64(d));
      const ld = await this.run('ld', board.ld.flatMap((x) => (x === '@OBJECTS' ? [...[...linked.keys()].sort(), ...libObjs, '/hw/core.a'] : [x])), inputs, ['/w/out.elf']);
      if (ld.log) log += `${ld.log}\n`;
      const elf = ld.out['/w/out.elf'];
      if (ld.code || !elf) {
        if (debugInfo && level === '-O0' && /will not fit|overflowed/.test(ld.log)) return this.build({ files, fqbn, warnings, force, debugInfo, level: '-Og' });
        return this.failed(log, t0, files);
      }
      const oc = await this.run('objcopy', ['-O', 'ihex', '-R', '.eeprom', '/w/out.elf', '/w/out.hex'], [['/w/out.elf', elf]], ['/w/out.hex']);
      if (oc.code || !oc.out['/w/out.hex']) return this.failed(`${log}${oc.log}`, t0, files);
      const size = this.sizes(elf), max = board.max[fqbn] || board.max.default;
      // too big unoptimised to debug: gcc's own "optimise for debugging" level is far smaller
      if (debugInfo && level === '-O0' && size.flash > max) return this.build({ files, fqbn, warnings, force, debugInfo, level: '-Og' });
      const pct = (x, y) => Math.floor((100 * x) / y);
      const output = `Sketch uses ${size.flash} bytes (${pct(size.flash, max)}%) of program storage space. Maximum is ${max} bytes.\nGlobal variables use ${size.ram} bytes (${pct(size.ram, board.ram)}%) of dynamic memory, leaving ${board.ram - size.ram} bytes for local variables. Maximum is ${board.ram} bytes.`;
      const res = { ok: true, local: true, seconds: (Date.now() - t0) / 1000, output, errors: this.clean(log), diagnostics: this.diagnostics(log, files), hex: dec.decode(oc.out['/w/out.hex']), plan: { ...board.plan, ...(board.planFor[fqbn] || {}) }, libraries: libs.map((l) => l.name) };
      if (size.flash > max || size.ram > board.ram) return { ...res, ok: false, hex: undefined, errors: `${res.errors}${output}\n${size.flash > max ? 'Sketch too big; see https://support.arduino.cc/hc/en-us/articles/360013825179 for tips on reducing it.' : 'Not enough memory; see https://support.arduino.cc/hc/en-us/articles/360013825179 for tips on reducing your footprint.'}` };
      if (debugInfo) res.debug = { ...avrDebugInfo(elf, names), mcu: res.plan.mcu, fcpu: 16e6, level };
      return res;
    }
    clean(log) { return log.replace(/\/w\//g, '').replace(/^cc1(plus)?: /gm, '').replace(/\/lib\//g, 'libraries/').replace(/\/hw\/core\//g, 'core/'); }
    failed(log, t0, files) {
      const errors = this.clean(log).trim() || 'The compiler stopped without a message.';
      return { ok: false, local: true, seconds: (Date.now() - t0) / 1000, output: '', errors, diagnostics: this.diagnostics(log, files) };
    }
    diagnostics(log, files) {
      const out = [];
      for (const line of this.clean(log).split('\n')) {
        const m = line.match(/^([^:\s][^:]*):(\d+):(?:(\d+):)? ?(fatal error|error|warning|note): (.*)$/);
        if (m && files[m[1]] != null) out.push({ file: m[1], line: +m[2], col: +(m[3] || 1), severity: m[4] === 'fatal error' ? 'error' : m[4], message: m[5] });
      }
      return out;
    }
    // arduino-cli's two numbers: .text + .data, and .data + .bss + .noinit
    sizes(elf) {
      const v = new DataView(elf.buffer, elf.byteOffset, elf.byteLength);
      const sh = v.getUint32(32, true), es = v.getUint16(46, true), n = v.getUint16(48, true), names = v.getUint32(sh + v.getUint16(50, true) * es + 16, true);
      let flash = 0, ram = 0;
      for (let i = 0; i < n; i++) {
        const o = sh + i * es; let name = '', p = names + v.getUint32(o, true);
        while (elf[p]) name += String.fromCharCode(elf[p++]);
        const s = v.getUint32(o + 20, true);
        if (['.text', '.data', '.bootloader'].includes(name)) flash += s;
        if (['.data', '.bss', '.noinit'].includes(name)) ram += s;
      }
      return { flash, ram };
    }
  }
  globalThis.AvrCC = AvrCC;
  globalThis.AvrCC.sketchToCpp = sketchToCpp;
  globalThis.AvrCC.includesOf = includesOf;
})();
