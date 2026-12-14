// Debugging in the browser: the compiled sketch runs on a simulated ATmega328P (avr8js, the
// simulator Wokwi uses), with the board's timers, serial port, ADC, EEPROM and I/O pins.
// Breakpoints, stepping, the call stack and variables come from the debug build's line table
// and DWARF information (see server.mjs avrDebugInfo).
import {
  CPU, avrInstruction, AVRTimer, timer0Config, timer1Config, timer2Config, AVRIOPort, portBConfig, portCConfig, portDConfig,
  AVRUSART, usart0Config, AVRADC, adcConfig, AVREEPROM, EEPROMMemoryBackend, PinState,
} from '../vendor/avr8js/index.js';
import { parseHex } from './flash/link.js';

const VECTORS_END = 0x68; // ATmega328P interrupt vector table, bytes

export class AvrDebugger {
  /** debug: { lines: [[addr, file, line]], functions, vars, locals, fcpu } */
  constructor({ hex, debug, onSerial = () => {}, onStop = () => {}, onRun = () => {} }) {
    this.debug = debug; this.hexText = hex;
    this.onSerial = onSerial; this.onStop = onStop; this.onRun = onRun;
    this.fcpu = debug.fcpu || 16e6;
    // addr -> {file, line}: the first address of each line is where a step can stop
    this.stmt = new Map();
    for (const [a, file, line] of debug.lines) this.stmt.set(a, { file, line });
    this.fns = [...debug.functions].sort((a, b) => a.addr - b.addr);
    // functions that contain the sketch's own code
    this.userFns = this.fns.filter((f) => debug.lines.some(([a]) => a >= f.addr && a < f.addr + Math.max(f.size, 2)));
    this.breakpoints = new Map(); // "file:line" -> { addrs: Set, line, enabled }
    // A function's first line-table entry is its prologue (the stack frame isn't set up yet):
    // like gdb, breakpoints and steps land on the next entry instead.
    this.entries = new Set();
    for (const f of this.userFns) {
      const first = this.stmt.get(f.addr);
      if (!first) continue;
      for (const [a, file, line] of debug.lines) if (a >= f.addr && a < f.addr + f.size && file === first.file && line === first.line) this.entries.add(a);
    }
    this.rxQueue = [];
    this.reset();
  }

  reset() {
    const image = parseHex(this.hexText);
    const prog = new Uint16Array(0x4000);
    for (let i = 0; i + 1 < image.length; i += 2) prog[i >> 1] = image[i] | (image[i + 1] << 8);
    const cpu = this.cpu = new CPU(prog, 0x800);
    this.timers = [new AVRTimer(cpu, timer0Config), new AVRTimer(cpu, timer1Config), new AVRTimer(cpu, timer2Config)];
    this.ports = { B: new AVRIOPort(cpu, portBConfig), C: new AVRIOPort(cpu, portCConfig), D: new AVRIOPort(cpu, portDConfig) };
    this.usart = new AVRUSART(cpu, usart0Config, this.fcpu);
    this.usart.onByteTransmit = (b) => this.onSerial(String.fromCharCode(b));
    this.adc = new AVRADC(cpu, adcConfig);
    for (let i = 0; i < 8; i++) this.adc.channelValues[i] = 2.5; // analog inputs read mid-scale
    this.eeprom = new AVREEPROM(cpu, new EEPROMMemoryBackend(1024));
    this.calls = []; // shadow call stack: { from, isr }
    this.running = false; this.until = null; this.reason = 'paused';
  }

  // ---------- locations ----------
  fnAt(a) {
    let lo = 0, hi = this.fns.length - 1, best = null;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (this.fns[m].addr <= a) { best = this.fns[m]; lo = m + 1; } else hi = m - 1; }
    return best && a < best.addr + Math.max(best.size, 2) ? best : null;
  }
  /** Source location of a code address: the line whose code starts at or before it, inside the same function. */
  locate(a) {
    const fn = this.fnAt(a);
    let loc = null, at = -1;
    if (fn && this.userFns.includes(fn)) for (const [addr, file, line] of this.debug.lines) if (addr <= a && addr >= fn.addr && addr > at) { at = addr; loc = { file, line }; }
    return { addr: a, fn: fn?.name || '??', file: loc?.file || null, line: loc?.line || null };
  }
  // Drop frames the stack has already returned past (a frame's SP is the SP before its call).
  unwind() { const sp = this.cpu.SP; while (this.calls.length && this.calls.at(-1).sp <= sp) this.calls.pop(); }
  frames() {
    const out = [this.locate(this.cpu.pc * 2)];
    for (let i = this.calls.length - 1; i >= 0; i--) { const c = this.calls[i]; out.push({ ...this.locate(c.from), isr: c.isr }); }
    return out;
  }
  userFrame() { return this.frames().find((f) => f.file); }

  // ---------- breakpoints ----------
  /** Lines without code move to the next line that has some, like the desktop IDE. */
  setBreakpoint(file, line) {
    const rows = this.debug.lines;
    const after = (a) => { const fn = this.fnAt(a); return rows.filter(([x]) => x > a && fn && x < fn.addr + fn.size && !this.entries.has(x)).sort((p, q) => p[0] - q[0])[0] || null; };
    for (const target of [...new Set(rows.filter(([, f, l]) => f === file && l >= line).map(([, , l]) => l))].sort((p, q) => p - q)) {
      const addrs = new Set(); let actual = target;
      for (const [a, f, l] of rows) {
        if (f !== file || l !== target) continue;
        if (this.entries.has(a)) { const n = after(a); if (n) { addrs.add(n[0]); actual = n[2]; } }
        else addrs.add(a);
      }
      if (addrs.size) {
        this.breakpoints.set(`${file}:${line}`, { file, line, actual, addrs, enabled: true });
        this.rebuild();
        return actual;
      }
    }
    return null;
  }
  clearBreakpoint(file, line) { this.breakpoints.delete(`${file}:${line}`); this.rebuild(); }
  enableBreakpoint(file, line, on) { const b = this.breakpoints.get(`${file}:${line}`); if (b) b.enabled = on; this.rebuild(); }
  rebuild() { this.bp = new Set(); for (const b of this.breakpoints.values()) if (b.enabled) for (const a of b.addrs) this.bp.add(a); }

  // ---------- running ----------
  continue() { this.until = null; this.start(); }
  stepInto() {
    const f = this.userFrame(), depth = this.depthOf(f);
    this.until = (a) => { const s = this.stmt.get(a); return s && !this.entries.has(a) && (s.line !== f?.line || s.file !== f?.file || this.calls.length !== depth); };
    this.start(true);
  }
  stepOver() {
    const f = this.userFrame(), depth = this.depthOf(f);
    this.until = (a) => { const s = this.stmt.get(a); return s && !this.entries.has(a) && this.calls.length <= depth && (this.calls.length < depth || s.line !== f?.line || s.file !== f?.file); };
    this.start(true);
  }
  stepOut() {
    const f = this.userFrame(), depth = this.depthOf(f);
    // like gdb's "finish": stop right after returning, partway through the caller's line
    this.until = () => this.calls.length < depth;
    this.start(true);
  }
  depthOf(frame) { const fr = this.frames(); const i = fr.indexOf(frame); return i < 0 ? this.calls.length : this.calls.length - i; }
  pause() { if (this.running) this.pauseRequested = true; }
  stop() { this.running = false; this.stopped = true; clearTimeout(this.timer); }

  start(stepping = false) {
    if (this.running) return;
    this.running = true; this.pauseRequested = false; this.skipBpAt = this.cpu.pc * 2;
    this.onRun();
    let last = performance.now();
    const slice = () => {
      if (!this.running) return;
      const now = performance.now();
      // real time when running freely; as fast as possible when stepping (a delay() is still a delay)
      const budget = stepping ? 4_000_000 : Math.min(this.fcpu / 20, ((now - last) / 1000) * this.fcpu);
      last = now;
      const why = this.execute(budget);
      if (why || this.pauseRequested) { this.running = false; this.until = null; this.reason = why || 'paused'; this.onStop(this.reason); return; }
      this.timer = setTimeout(slice, stepping ? 0 : 4);
    };
    this.timer = setTimeout(slice, 0);
  }

  execute(budget) {
    const cpu = this.cpu, end = cpu.cycles + budget, bp = this.bp || new Set(), until = this.until;
    // feed queued serial input
    while (this.rxQueue.length && this.usart.rxBusy === false) { if (!this.usart.writeByte(this.rxQueue[0])) break; this.rxQueue.shift(); }
    while (cpu.cycles < end) {
      const a = cpu.pc * 2;
      if (a !== this.skipBpAt) {
        if (bp.has(a)) return 'breakpoint';
        if (until && until(a)) return 'step';
      } else this.skipBpAt = -1;
      const op = cpu.progMem[cpu.pc];
      const sp = cpu.SP;
      // calls (but not "rcall .+0", which gcc uses to reserve stack space)
      if ((op & 0xfe0e) === 0x940e || ((op & 0xf000) === 0xd000 && op !== 0xd000) || op === 0x9509 || op === 0x9519) this.calls.push({ from: a, sp });
      avrInstruction(cpu);
      cpu.tick();
      if (op === 0x9508 || op === 0x9518) this.unwind();
      // an interrupt was taken: the CPU pushed the PC and jumped into the vector table
      else if (cpu.pc * 2 < VECTORS_END && cpu.SP === sp - 2 && op !== 0x940c) this.calls.push({ from: a, sp, isr: true });
    }
    if (this.rxQueue.length) this.usart.writeByte(this.rxQueue[0]) && this.rxQueue.shift();
    return null;
  }
  sendSerial(text) { for (const c of new TextEncoder().encode(text)) this.rxQueue.push(c); }

  // ---------- inspecting ----------
  read(addr, size) { return this.cpu.data.subarray(addr, addr + size); }
  format(v, addr) {
    const dv = new DataView(this.cpu.data.buffer, this.cpu.data.byteOffset);
    const one = (kind, size, at) => {
      if (at + size > this.cpu.data.length) return '?';
      switch (kind) {
        case 'bool': return dv.getUint8(at) ? 'true' : 'false';
        case 'float': return size === 4 ? String(+dv.getFloat32(at, true).toPrecision(7)) : '?';
        case 'signed_char': case 'unsigned_char': { const c = dv.getUint8(at); return `${kind === 'signed_char' ? (c << 24) >> 24 : c}${c >= 32 && c < 127 ? ` '${String.fromCharCode(c)}'` : ''}`; }
        case 'signed': return String(size === 1 ? dv.getInt8(at) : size === 2 ? dv.getInt16(at, true) : dv.getInt32(at, true));
        case 'unsigned': return String(size === 1 ? dv.getUint8(at) : size === 2 ? dv.getUint16(at, true) : dv.getUint32(at, true));
        case 'pointer': return `0x${dv.getUint16(at, true).toString(16).padStart(4, '0')}`;
        default: return [...this.read(at, Math.min(size, 16))].map((x) => x.toString(16).padStart(2, '0')).join(' ') + (size > 16 ? ' …' : '');
      }
    };
    if (v.kind === 'array' && v.element) {
      const n = Math.min(v.count, 32), parts = [];
      for (let i = 0; i < n; i++) parts.push(one(v.element.kind, v.element.size, addr + i * v.element.size));
      if (v.element.kind === 'signed_char' || v.element.kind === 'unsigned_char') {
        const bytes = [...this.read(addr, v.count)]; const z = bytes.indexOf(0);
        return `"${String.fromCharCode(...bytes.slice(0, z < 0 ? bytes.length : z)).replace(/[^\x20-\x7e]/g, '.')}"`;
      }
      return `[${parts.join(', ')}${v.count > n ? ', …' : ''}]`;
    }
    return one(v.kind, v.size, addr);
  }
  globals(names) {
    return this.debug.vars.filter((v) => !names || names.has(v.name)).map((v) => ({ name: v.name, type: v.type, value: this.format(v, v.addr) }));
  }
  locals() {
    const top = this.frames()[0];
    if (!top.file) return [];
    const a = top.addr, y = this.cpu.data[28] | (this.cpu.data[29] << 8);
    const inScope = this.debug.locals.filter((l) => a >= l.low && a < l.high && (!top.fn || l.fn === top.fn.replace(/\(.*$/, '').split('::').pop()));
    // innermost first, one entry per name
    const seen = new Set();
    return inScope.sort((p, q) => (q.low - p.low)).filter((l) => !seen.has(l.name) && seen.add(l.name))
      .map((l) => ({ name: l.name, type: l.type, value: this.format(l, y + l.offset), param: l.param }));
  }
  registers() {
    const c = this.cpu;
    return { PC: `0x${(c.pc * 2).toString(16).padStart(4, '0')}`, SP: `0x${c.SP.toString(16)}`, SREG: c.SREG.toString(2).padStart(8, '0'), cycles: c.cycles, ms: (c.cycles / this.fcpu * 1000).toFixed(1) };
  }
  /** D0-D13 and A0-A5: 'high' | 'low' | 'input' */
  pins() {
    const st = (p, i) => { const s = p.pinState(i); return s === PinState.High ? 'high' : s === PinState.Low ? 'low' : 'input'; };
    const out = [];
    for (let i = 0; i < 8; i++) out.push(['D' + i, st(this.ports.D, i)]);
    for (let i = 0; i < 6; i++) out.push(['D' + (8 + i), st(this.ports.B, i)]);
    for (let i = 0; i < 6; i++) out.push(['A' + i, st(this.ports.C, i)]);
    return out;
  }
}
