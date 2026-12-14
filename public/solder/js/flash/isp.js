// In-system programming through an "Arduino as ISP" (an Arduino running the ArduinoISP
// example) or another STK500v1 serial programmer, driven the way avrdude's stk500v1
// programmer drives one. Used by Tools › Burn Bootloader and Sketch › Upload Using Programmer.
import { AVR, TimeoutError, NoSyncError, checkSignature, hex2, sleep } from './link.js';

const INSYNC = 0x14, OK = 0x10, EOP = 0x20;
// Bits of the extended fuse that exist on each chip (the rest read back as 1).
const EFUSE_MASK = { atmega32u4: 0x0f, atmega2560: 0x07, atmega1280: 0x07, atmega328p: 0x07, atmega328: 0x07, atmega328pb: 0x0f, atmega168: 0x07, atmega168p: 0x07 };
const FUSE = {
  low: { write: [0xac, 0xa0], read: [0x50, 0x00] },
  high: { write: [0xac, 0xa8], read: [0x58, 0x08] },
  ext: { write: [0xac, 0xa4], read: [0x50, 0x08] },
  lock: { write: [0xac, 0xe0], read: [0x58, 0x00] },
};

export class IspError extends Error {}

class Isp {
  constructor(link, mcu, log) {
    this.link = link; this.mcu = mcu; this.chip = AVR[mcu]; this.log = log;
    if (!this.chip) throw new IspError(`Programming a ${mcu} from the browser isn't supported yet.`);
  }
  async cmd(bytes, replyLen = 0, timeout = 1000) {
    await this.link.write([...bytes, EOP]);
    const head = await this.link.read(1, timeout);
    if (head[0] !== INSYNC) throw new IspError(`Programmer out of sync (got ${hex2(head)}).`);
    const data = replyLen ? await this.link.read(replyLen, timeout) : new Uint8Array();
    const tail = await this.link.read(1, timeout);
    if (tail[0] !== OK) throw new IspError(`Programmer refused a command (got ${hex2(tail)}). Check the wiring to the target board.`);
    return data;
  }
  // Opening the port resets the programmer board; ArduinoISP starts after its own bootloader
  // gives up (about 1.5 s), so keep asking for a while.
  async sync() {
    const end = Date.now() + 6000;
    while (Date.now() < end) {
      try {
        await this.link.write([0x30, EOP]);
        const r = await this.link.read(2, 250);
        if (r[0] === INSYNC && r[1] === OK) { await sleep(30); this.link.flush(); return; }
      } catch (e) { if (!(e instanceof TimeoutError)) throw e; }
      this.link.flush();
    }
    throw new NoSyncError('The programmer did not answer. Check that the ArduinoISP sketch is running on it (File › Examples › 11.ArduinoISP) and that its port is selected.');
  }
  async start() {
    const c = this.chip, eep = c.eeprom || 1024;
    // STK_SET_DEVICE: ArduinoISP takes the flash page size from here.
    await this.cmd([0x42, 0x86, 0x00, 0x00, 0x01, 0x01, 0x01, 0x01, 0x03, 0xff, 0xff, 0xff, 0xff,
      (c.page >> 8) & 0xff, c.page & 0xff, (eep >> 8) & 0xff, eep & 0xff,
      (c.flash >>> 24) & 0xff, (c.flash >> 16) & 0xff, (c.flash >> 8) & 0xff, c.flash & 0xff]);
    await this.cmd([0x45, 0x05, 0x04, 0xd7, 0xc2, 0x00]); // STK_SET_DEVICE_EXT
    await this.cmd([0x50]); // enter programming mode (resets the target)
  }
  async leave() { await this.cmd([0x51]); }
  async universal(a, b, c, d) { return (await this.cmd([0x56, a, b, c, d], 1))[0]; }
  async signature() {
    const sig = await this.cmd([0x75], 3);
    this.log(`Device signature = ${hex2(sig)}`);
    if (sig.every((x) => x === 0x00) || sig.every((x) => x === 0xff)) {
      throw new IspError(`The target chip doesn't answer (signature ${hex2(sig)}). Check the wiring: programmer pin 13→SCK, 12→MISO, 11→MOSI, 10→RESET, plus 5V and GND.`);
    }
    checkSignature(sig, this.mcu);
  }
  async erase() {
    this.log('erasing chip');
    await this.universal(0xac, 0x80, 0x00, 0x00);
    await sleep(20);
    // Like avrdude: leave and re-enter programming mode after a chip erase.
    await this.leave(); await this.cmd([0x50]);
  }
  async readFuse(kind) { const [a, b] = FUSE[kind].read; return this.universal(a, b, 0x00, 0x00); }
  async writeFuse(kind, value, label) {
    const [a, b] = FUSE[kind].write;
    await this.universal(a, b, 0x00, value);
    await sleep(10);
    const got = await this.readFuse(kind);
    const mask = kind === 'ext' ? EFUSE_MASK[this.mcu] ?? 0xff : kind === 'lock' ? 0x3f : 0xff;
    if ((got & mask) !== (value & mask)) throw new IspError(`${label} didn't stick: wrote 0x${value.toString(16)}, read back 0x${got.toString(16)}.`);
    this.log(`${label.padEnd(9)} 0x${value.toString(16).padStart(2, '0')} written and verified`);
  }
  async writeFlash(image, progress, verify) {
    const size = this.chip.page;
    const list = [];
    for (let a = 0; a < image.length; a += size) {
      const p = new Uint8Array(size).fill(0xff);
      p.set(image.subarray(a, a + size));
      if (p.some((x) => x !== 0xff)) list.push({ addr: a, data: p }); // erased pages are already 0xff
    }
    if (image.length > this.chip.flash) throw new IspError('The image is larger than the chip flash.');
    let ext = -1;
    const setAddr = async (byteAddr) => {
      const w = byteAddr >> 1;
      if (this.chip.flash > 0x20000 && (w >> 16) !== ext) { ext = w >> 16; await this.universal(0x4d, 0x00, ext, 0x00); }
      await this.cmd([0x55, w & 0xff, (w >> 8) & 0xff]);
    };
    const total = list.length * (verify ? 2 : 1);
    let done = 0;
    for (const p of list) {
      await setAddr(p.addr);
      await this.cmd([0x64, (size >> 8) & 0xff, size & 0xff, 0x46, ...p.data], 0, 3000);
      progress(++done / total, 'Writing');
    }
    if (verify) {
      ext = -1;
      for (const p of list) {
        await setAddr(p.addr);
        const got = await this.cmd([0x74, (size >> 8) & 0xff, size & 0xff, 0x46], size, 3000);
        for (let i = 0; i < size; i++) if (got[i] !== p.data[i]) throw new IspError(`Verification error at 0x${(p.addr + i).toString(16)}: wrote 0x${p.data[i].toString(16)}, read 0x${got[i].toString(16)}.`);
        progress(++done / total, 'Reading');
      }
    }
    return list.length * size;
  }
}

async function session(link, mcu, log, fn) {
  // DTR low then high resets the programmer board, as opening the port does in avrdude.
  await link.setSignals(false, false); await sleep(100); await link.setSignals(true, true);
  const isp = new Isp(link, mcu, log);
  await isp.sync();
  await isp.start();
  try { return await fn(isp); }
  finally { try { await isp.leave(); } catch {} }
}

// Tools › Burn Bootloader: erase, unlock, set the fuses, write the bootloader, lock it.
export async function burnBootloader(link, { mcu, bootloader: b, image, log = () => {}, progress = () => {}, verify = true }) {
  return session(link, mcu, log, async (isp) => {
    await isp.signature();
    await isp.erase();
    if (b.unlock != null) await isp.writeFuse('lock', b.unlock, 'Unlock');
    if (b.ext != null) await isp.writeFuse('ext', b.ext, 'Ext fuse');
    if (b.high != null) await isp.writeFuse('high', b.high, 'High fuse');
    if (b.low != null) await isp.writeFuse('low', b.low, 'Low fuse');
    const bytes = await isp.writeFlash(image, progress, verify);
    if (b.lock != null) await isp.writeFuse('lock', b.lock, 'Lock');
    return { bytes };
  });
}

// Sketch › Upload Using Programmer: erase and write the sketch (this removes the bootloader).
export async function programFlash(link, image, { mcu, log = () => {}, progress = () => {}, verify = true }) {
  return session(link, mcu, log, async (isp) => {
    await isp.signature();
    await isp.erase();
    return { bytes: await isp.writeFlash(image, progress, verify) };
  });
}
