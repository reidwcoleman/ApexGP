// SAM-BA, the protocol bossac speaks: Arduino SAMD boards (Zero, MKR, Nano 33 IoT), Adafruit
// M0/M4 boards, the Nano 33 BLE and the UNO R4 WiFi. It uses the Arduino bootloader extensions
// (X = erase, Y = copy buffer to flash, Z = CRC, K = reset), like bossac 1.9 with -U.
import { TimeoutError, sleep } from './link.js';

const enc = new TextEncoder();
const hex8 = (n) => (n >>> 0).toString(16).toUpperCase().padStart(8, '0');

// CRC-16/XMODEM, the checksum the bootloader's Z command returns.
const CRC_TABLE = (() => {
  const t = new Uint16Array(256);
  for (let i = 0; i < 256; i++) { let c = i << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? (c << 1) ^ 0x1021 : c << 1; t[i] = c & 0xffff; }
  return t;
})();
export function crc16(data, crc = 0) { for (const b of data) crc = ((crc << 8) ^ CRC_TABLE[((crc >> 8) ^ b) & 0xff]) & 0xffff; return crc; }

export class SambaError extends Error {}

// bossac's word-copy helper; Arduino bootloaders don't run it (they have the Y command), but
// bossac loads it, so do the same in case a bootloader expects the RAM layout.
const WORD_COPY = [0x09, 0x48, 0x0a, 0x49, 0x0a, 0x4a, 0x02, 0xe0, 0x08, 0xc9, 0x08, 0xc0, 0x01, 0x3a, 0x00, 0x2a,
  0xfa, 0xd1, 0x04, 0x48, 0x00, 0x28, 0x01, 0xd1, 0x01, 0x48, 0x85, 0x46, 0x70, 0x47, 0xc0, 0x46, ...new Array(20).fill(0)];

class Samba {
  constructor(link, log) { this.link = link; this.log = log; }
  async send(text) { await this.link.write(enc.encode(text)); }
  // Read until "\n\r" (or the given count), the bootloader's line ending.
  async line(timeout = 1000, max = 256) {
    let s = '';
    const end = Date.now() + timeout;
    while (s.length < max) {
      let b;
      try { b = await this.link.read(1, Math.max(50, end - Date.now())); } catch (e) { if (e instanceof TimeoutError && s) break; throw e; }
      s += String.fromCharCode(b[0]);
      if (s.endsWith('\n\r')) break;
    }
    return s;
  }
  async init() {
    this.link.flush();
    await this.send('N#');
    try { await this.link.read(2, 1000); } catch (e) { if (e instanceof TimeoutError) throw new SambaError('no answer'); throw e; }
    await this.send('V#');
    this.version = (await this.line(1000)).replace(/[\r\n]+$/, '');
    const ext = this.version.match(/\[Arduino:([A-Z]*)\]/)?.[1] || '';
    this.can = { erase: ext.includes('X'), buffer: ext.includes('Y'), crc: ext.includes('Z'), reset: ext.includes('K'), identify: ext.includes('I') };
    if (!this.can.erase || !this.can.buffer) {
      throw new SambaError(`This board's bootloader (${this.version || 'unknown'}) is too old to be programmed from the browser. Update it with Tools › Burn Bootloader, or upload from the computer running Solder.`);
    }
  }
  async readWord(addr) {
    await this.send(`w${hex8(addr)},4#`);
    const b = await this.link.read(4, 1000);
    return (b[0] | (b[1] << 8) | (b[2] << 16) | (b[3] << 24)) >>> 0;
  }
  async writeWord(addr, value) { await this.send(`W${hex8(addr)},${hex8(value)}#`); }
  async identify() { await this.send('I#'); return (await this.line(500)).replace(/[^\x20-\x7e]/g, ''); }
  async chip() {
    if (this.can.identify) {
      const id = await this.identify();
      // These bootloaders (Nano 33 BLE, UNO R4 WiFi) take addresses relative to the sketch area.
      return { name: id || 'unknown', page: 4096, applet: 0, words: 0x400, stack: 0, buffer: 0x34, relative: true };
    }
    await this.readWord(0);
    const cpu = (await this.readWord(0xe000ed00)) & 0xfff0;
    if (cpu === 0xc600) { // Cortex-M0+: SAMD21 / SAMR21 / SAML21 (BOSSA's device table)
      const did = await this.readWord(0x41002018);
      const sel = did & 0xff, fam = (did >>> 16) & 0xffff;
      const x15 = [0x03, 0x08, 0x0d, 0x21, 0x24, 0x27, 0x56, 0x63], x16 = [0x02, 0x07, 0x0c, 0x20, 0x23, 0x26, 0x55, 0x62, 0x1e, 0x1b, 0x11, 0x16], x17 = [0x01, 0x06, 0x0b, 0x10, 0x1d, 0x1a, 0x15];
      const user = fam === 0x1081 && sel === 0x1c ? 0x20000800 : x15.includes(sel) ? 0x20000800 : x16.includes(sel) ? 0x20001000 : x17.includes(sel) ? 0x20002000 : 0x20004000;
      // The same RAM buffer bossac 1.7 (Arduino's) uses: 0x20005000 on 32 KB parts.
      return { name: `SAMD21 (DID ${hex8(did)})`, page: 64, applet: user, words: 64 / 4, stack: user * 2 - 0x20000000, buffer: user === 0x20004000 ? 0x20005000 : user + 0x34 };
    }
    if (cpu === 0xc240) { // Cortex-M4: SAMD51 / SAME5x
      const did = await this.readWord(0x41002018);
      return { name: `SAMD51 (DID ${hex8(did)})`, page: 512, applet: 0x20004000, words: 512 / 4, stack: 0x20008000, buffer: 0x20005000 };
    }
    throw new SambaError(`Unknown chip (CPUID ${hex8(cpu)}).`);
  }
  async erase(offset) {
    await this.send(`X${hex8(offset)}#`);
    const r = await this.line(30000, 3);
    if (r[0] !== 'X') throw new SambaError('Erase failed.');
  }
  async writeData(addr, data) {
    await this.send(`S${hex8(addr)},${hex8(data.length)}#`);
    // The bootloader gets confused when the command and its data share a USB packet.
    await sleep(2);
    await this.link.write(data);
  }
  async copyToFlash(src, dst, size) {
    await this.send(`Y${hex8(src)},0#`);
    if ((await this.line(2000, 3))[0] !== 'Y') throw new SambaError('Write failed.');
    await this.send(`Y${hex8(dst)},${hex8(size)}#`);
    if ((await this.line(10000, 3))[0] !== 'Y') throw new SambaError('Write failed.');
  }
  async checksum(addr, size) {
    await this.send(`Z${hex8(addr)},${hex8(size)}#`);
    const r = await this.line(10000, 12);
    if (r[0] !== 'Z') throw new SambaError('Checksum failed.');
    return parseInt(r.slice(1, 9), 16) & 0xffff;
  }
  async reset(family) {
    if (this.can.reset) return this.send('K#');
    if (/SAMD/.test(family)) return this.writeWord(0xe000ed0c, 0x05fa0004);
  }
}

/** Erase, write, verify and start `bin` at `offset` (bytes). */
export async function flashSamba(link, bin, { offset = 0x2000, log = () => {}, progress = () => {}, verify = true }) {
  const s = new Samba(link, log);
  let ok = false;
  for (let i = 0; i < 3 && !ok; i++) {
    try { await s.init(); ok = true; } catch (e) { if (!(e instanceof SambaError) || !/no answer/.test(e.message)) throw e; await sleep(300); }
  }
  if (!ok) throw new SambaError('No device found on the upload port. Double-tap the board’s reset button to put it in bootloader mode, then upload again.');
  log(`Bootloader: ${s.version}`);
  const chip = await s.chip();
  log(`Device: ${chip.name}`);
  await s.writeData(chip.applet, Uint8Array.from(WORD_COPY));
  await s.writeWord(chip.applet + 0x30, chip.words);
  await s.writeWord(chip.applet + 0x20, chip.stack);
  if (chip.relative) offset = 0;
  else if (offset === 0) throw new SambaError('Refusing to write at address 0: that would erase the bootloader.');
  await s.erase(offset);
  log(`Erase flash done`);
  const CHUNK = 4096;
  const chunks = Math.ceil(bin.length / CHUNK);
  const total = chunks * (verify ? 2 : 1);
  let done = 0;
  for (let at = 0; at < bin.length; at += CHUNK) {
    let part = bin.subarray(at, at + CHUNK);
    if (part.length % chip.page) { const p = new Uint8Array(Math.ceil(part.length / chip.page) * chip.page); p.set(part); part = p; }
    await s.writeData(chip.buffer, part);
    await s.copyToFlash(chip.buffer, offset + at, part.length);
    progress(++done / total, 'Writing');
  }
  if (verify && s.can.crc) {
    for (let at = 0; at < bin.length; at += CHUNK) {
      const part = bin.subarray(at, at + CHUNK);
      const got = await s.checksum(offset + at, part.length);
      if (got !== crc16(part)) throw new SambaError(`Verify failed at 0x${(offset + at).toString(16)} (checksum ${got.toString(16)}, expected ${crc16(part).toString(16)}).`);
      progress(++done / total, 'Verifying');
    }
  }
  log(`Wrote ${bin.length} bytes at 0x${offset.toString(16)}`);
  try { await s.reset(chip.name); } catch {}
  return { bytes: bin.length };
}
