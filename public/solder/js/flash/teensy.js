// Teensy's HalfKay bootloader over WebHID, as teensy_loader_cli does it.
export const TEENSY = {
  // mcu (from the board's build.mcu / board name) -> code size, block size, report header size, flash base
  imxrt1062: { code: 8126464, block: 1024, header: 64, base: 0x60000000, name: 'Teensy 4.x' },
  imxrt1062_41: { code: 8126464, block: 1024, header: 64, base: 0x60000000, name: 'Teensy 4.1' },
  mk66fx1m0: { code: 1048576, block: 1024, header: 64, base: 0, name: 'Teensy 3.6' },
  mk64fx512: { code: 524288, block: 1024, header: 64, base: 0, name: 'Teensy 3.5' },
  mk20dx256: { code: 262144, block: 1024, header: 64, base: 0, name: 'Teensy 3.2' },
  mkl26z64: { code: 63488, block: 512, header: 64, base: 0, name: 'Teensy LC' },
  atmega32u4: { code: 32256, block: 128, header: 2, base: 0, name: 'Teensy 2.0' },
  at90usb1286: { code: 130048, block: 256, header: 2, base: 0, name: 'Teensy++ 2.0' },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Intel HEX to { base, data }, keeping the lowest address as the base (Teensy 4 code lives at 0x60000000). */
export function parseHexBased(text) {
  const bytes = new Map(); let ext = 0, min = Infinity, max = 0;
  for (const raw of text.split(/\r?\n/)) {
    const l = raw.trim(); if (!l) continue;
    const r = l.slice(1).match(/../g).map((h) => parseInt(h, 16));
    const [len, hi, lo, type] = r;
    if (type === 0) { const a = ext + ((hi << 8) | lo); for (let i = 0; i < len; i++) bytes.set(a + i, r[4 + i]); min = Math.min(min, a); max = Math.max(max, a + len); }
    else if (type === 1) break;
    else if (type === 2) ext = ((r[4] << 8) | r[5]) << 4;
    else if (type === 4) ext = (((r[4] << 8) | r[5]) << 16) >>> 0;
  }
  const data = new Uint8Array(max - min).fill(0xff);
  for (const [a, b] of bytes) data[a - min] = b;
  return { base: min, data };
}

/** Program a Teensy in HalfKay mode (an opened WebHID device). */
export async function flashTeensy(device, hexText, { mcu, log = () => {}, progress = () => {} }) {
  const t = TEENSY[mcu];
  if (!t) throw new Error(`Uploading to ${mcu} isn't supported yet.`);
  const { base, data } = parseHexBased(hexText);
  const start = base - t.base;
  if (start < 0 || start + data.length > t.code) throw new Error(`The program doesn't fit this ${t.name}.`);
  if (!device.opened) await device.open();
  const blocks = [];
  for (let a = 0; a < data.length; a += t.block) {
    const chunk = new Uint8Array(t.block).fill(0xff); chunk.set(data.subarray(a, a + t.block));
    if (a === 0 || chunk.some((x) => x !== 0xff)) blocks.push({ addr: start + a, chunk });
  }
  log(`${t.name}: ${data.length} bytes, ${blocks.length} blocks`);
  for (const [i, b] of blocks.entries()) {
    const rep = new Uint8Array(t.header + t.block);
    if (t.header === 2) { rep[0] = b.addr & 0xff; rep[1] = (b.addr >> 8) & 0xff; }
    else { rep[0] = b.addr & 0xff; rep[1] = (b.addr >> 8) & 0xff; rep[2] = (b.addr >> 16) & 0xff; }
    rep.set(b.chunk, t.header);
    // The first block erases the chip, which takes a few seconds: retry while it is busy.
    for (let tries = 0; ; tries++) {
      try { await device.sendReport(0, rep); break; }
      catch (e) { if (tries > (i === 0 ? 40 : 10)) throw new Error(`The Teensy stopped answering (${e.message}).`); await sleep(i === 0 ? 100 : 20); }
    }
    progress((i + 1) / blocks.length, 'Writing');
  }
  // Address 0xFFFFFF tells HalfKay to start the program.
  const boot = new Uint8Array(t.header + t.block);
  boot[0] = 0xff; boot[1] = 0xff; boot[2] = t.header === 2 ? 0 : 0xff;
  try { await device.sendReport(0, boot); } catch {}
  try { await device.close(); } catch {}
  return { bytes: data.length };
}
