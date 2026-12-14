// A byte stream over a Web Serial port with timed reads.
// The uploaders only use open/close/write/read/flush/setSignals, so tests can
// swap in a simulated board with the same shape.
export class TimeoutError extends Error {}
// The bootloader never answered: wrong speed, wrong board type, or the board didn't reset.
export class NoSyncError extends Error {}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class SerialLink {
  constructor(port) {
    this.port = port;
    this.buf = [];
    this.waiters = [];
    this.reading = null;
  }

  async open(baudRate) {
    await this.port.open({ baudRate, bufferSize: 8192 });
    this.reader = this.port.readable.getReader();
    this.writer = this.port.writable.getWriter();
    this.closed = false;
    this.reading = (async () => {
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) break;
          for (const b of value) this.buf.push(b);
          this._wake();
        }
      } catch { /* port went away */ }
    })();
  }

  _wake() { const w = this.waiters; this.waiters = []; w.forEach((f) => f()); }

  async close() {
    if (this.closed) return;
    this.closed = true;
    try { await this.reader?.cancel(); } catch {}
    try { this.reader?.releaseLock(); } catch {}
    try { await this.reading; } catch {}
    try { this.writer?.releaseLock(); } catch {}
    try { await this.port.close(); } catch {}
  }

  async write(bytes) { await this.writer.write(bytes instanceof Uint8Array ? bytes : Uint8Array.from(bytes)); }

  async setSignals(dtr, rts) { await this.port.setSignals({ dataTerminalReady: dtr, requestToSend: rts }); }

  flush() { this.buf.length = 0; }

  async read(n, timeoutMs = 1000) {
    const deadline = Date.now() + timeoutMs;
    while (this.buf.length < n) {
      const left = deadline - Date.now();
      if (left <= 0) throw new TimeoutError(`No reply from the board (wanted ${n} bytes, got ${this.buf.length}).`);
      await new Promise((res) => { this.waiters.push(res); setTimeout(res, left); });
    }
    return Uint8Array.from(this.buf.splice(0, n));
  }
}

// Intel HEX to a flat image starting at address 0.
export function parseHex(text) {
  const bytes = new Map();
  let base = 0, max = 0;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line[0] !== ':') throw new Error('Not an Intel HEX file.');
    const rec = line.slice(1).match(/../g).map((h) => parseInt(h, 16));
    const sum = rec.reduce((a, b) => a + b, 0) & 0xff;
    if (sum !== 0) throw new Error('HEX checksum error.');
    const [len, hi, lo, type] = rec;
    const data = rec.slice(4, 4 + len);
    if (type === 0) {
      const addr = base + ((hi << 8) | lo);
      data.forEach((b, i) => bytes.set(addr + i, b));
      max = Math.max(max, addr + len);
    } else if (type === 1) break;
    else if (type === 2) base = ((data[0] << 8) | data[1]) << 4;
    else if (type === 4) base = ((data[0] << 8) | data[1]) << 16;
  }
  const image = new Uint8Array(max).fill(0xff);
  for (const [a, b] of bytes) image[a] = b;
  return image;
}

// Chip facts the AVR uploaders need.
export const AVR = {
  atmega328p: { sig: [0x1e, 0x95, 0x0f], page: 128, flash: 32768 },
  atmega328: { sig: [0x1e, 0x95, 0x14], page: 128, flash: 32768 },
  atmega328pb: { sig: [0x1e, 0x95, 0x16], page: 128, flash: 32768 },
  atmega168: { sig: [0x1e, 0x94, 0x06], page: 128, flash: 16384 },
  atmega168p: { sig: [0x1e, 0x94, 0x0b], page: 128, flash: 16384 },
  atmega2560: { sig: [0x1e, 0x98, 0x01], page: 256, flash: 262144 },
  atmega1280: { sig: [0x1e, 0x97, 0x03], page: 256, flash: 131072 },
  atmega32u4: { sig: [0x1e, 0x95, 0x87], page: 128, flash: 32768 },
  atmega8: { sig: [0x1e, 0x93, 0x07], page: 64, flash: 8192 },
};

export const hex2 = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(' ');

const CHIP_BOARDS = {
  atmega328p: 'Arduino UNO / Nano', atmega328: 'Arduino UNO / Nano', atmega328pb: 'an ATmega328PB board', atmega168: 'Arduino Nano (ATmega168)', atmega168p: 'Arduino Nano (ATmega168)',
  atmega2560: 'Arduino Mega 2560', atmega1280: 'Arduino Mega (ATmega1280)', atmega32u4: 'Arduino Leonardo / Micro', atmega8: 'Arduino NG (ATmega8)',
};
export const chipName = (sig) => Object.keys(AVR).find((k) => AVR[k].sig.every((v, i) => v === sig[i])) || null;
export class WrongChipError extends Error {}
export function checkSignature(got, mcu) {
  const want = AVR[mcu]?.sig;
  if (!want) return;
  // The 328P and the plain 328 share a bootloader; accept either.
  const alias = mcu.startsWith('atmega328') ? [AVR.atmega328p.sig, AVR.atmega328.sig, AVR.atmega328pb.sig] : [want];
  if (!alias.some((s) => s.every((v, i) => v === got[i]))) {
    const found = chipName(got);
    const e = new WrongChipError(found
      ? `Wrong board selected: the connected board has an ${found.toUpperCase()} (${CHIP_BOARDS[found] || found}), but the selected board uses an ${mcu.toUpperCase()}. Pick the matching board and upload again.`
      : `The connected chip reports signature ${hex2(got)}, which doesn't match ${mcu.toUpperCase()} (${hex2(want)}). Check the board you picked.`);
    e.found = found;
    throw e;
  }
}

export function pages(image, size) {
  const out = [];
  for (let a = 0; a < image.length; a += size) {
    const p = new Uint8Array(size).fill(0xff);
    p.set(image.subarray(a, a + size));
    out.push({ addr: a, data: p });
  }
  return out;
}
