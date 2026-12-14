// UPDI through a jtag2updi bridge (JTAGICE mkII framing), the way avrdude -c jtag2updi does it:
// the Nano Every and UNO WiFi Rev2 (their USB chip runs a jtag2updi bridge after a 1200-baud
// touch), and any jtag2updi programmer for megaAVR 0-series / tinyAVR chips.
import { TimeoutError, sleep, hex2 } from './link.js';

// CRC-16 as the JTAGICE mkII uses it (reflected CCITT, start 0xFFFF).
const TABLE = (() => { const t = new Uint16Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x8408 : c >>> 1; t[i] = c; } return t; })();
export const jtagCrc = (bytes, crc = 0xffff) => { for (const b of bytes) crc = (crc >>> 8) ^ TABLE[(crc ^ b) & 0xff]; return crc & 0xffff; };

// Parts: memory offsets in the UPDI data space (avrdude.conf).
export const UPDI_PARTS = {
  atmega4809: { sig: [0x1e, 0x96, 0x51], flash: 0x4000, flashSize: 48 * 1024, page: 128, eepromPage: 64, fuses: 0x1280, signature: 0x1100 },
  atmega4808: { sig: [0x1e, 0x96, 0x50], flash: 0x4000, flashSize: 48 * 1024, page: 128, eepromPage: 64, fuses: 0x1280, signature: 0x1100 },
  atmega3209: { sig: [0x1e, 0x95, 0x31], flash: 0x4000, flashSize: 32 * 1024, page: 128, eepromPage: 64, fuses: 0x1280, signature: 0x1100 },
  atmega3208: { sig: [0x1e, 0x95, 0x30], flash: 0x4000, flashSize: 32 * 1024, page: 128, eepromPage: 64, fuses: 0x1280, signature: 0x1100 },
  attiny1614: { sig: [0x1e, 0x94, 0x22], flash: 0x8000, flashSize: 16 * 1024, page: 64, eepromPage: 32, fuses: 0x1280, signature: 0x1100 },
  attiny3216: { sig: [0x1e, 0x95, 0x21], flash: 0x8000, flashSize: 32 * 1024, page: 128, eepromPage: 64, fuses: 0x1280, signature: 0x1100 },
};

const CMND = { RESET: 0x0b, GET_SYNC: 0x0f, SIGN_OFF: 0x00, SIGN_ON: 0x01, SET_PARAM: 0x02, WRITE_MEM: 0x04, READ_MEM: 0x05, GO: 0x08, SET_DEVDESCR: 0x0c, ENTER_PROGMODE: 0x14, LEAVE_PROGMODE: 0x15, XMEGA_ERASE: 0x34 };
const RSP = { OK: 0x80, MEMORY: 0x82, SIGN_ON: 0x86, NO_TARGET_POWER: 0xab, ILLEGAL_MCU_STATE: 0xa5 };
const MTYPE = { FLASH: 0xc0, FUSE: 0xb2, SIGN: 0xb4 };
const BAUD_CODE = { 19200: 0x04, 38400: 0x05, 57600: 0x06, 115200: 0x07 };

export class UpdiError extends Error {}

class Jtag2 {
  constructor(link) { this.link = link; this.seq = 0; }
  async cmd(body, timeout = 2000) {
    const seq = this.seq++ & 0xffff;
    const head = [0x1b, seq & 0xff, seq >> 8, body.length & 0xff, (body.length >> 8) & 0xff, 0, 0, 0x0e];
    const frame = [...head, ...body];
    const crc = jtagCrc(frame);
    await this.link.write([...frame, crc & 0xff, crc >> 8]);
    // Read frames until the answer to this one arrives (event frames have seq 0xffff).
    for (;;) {
      let b;
      do { b = (await this.link.read(1, timeout))[0]; } while (b !== 0x1b);
      const h = await this.link.read(7, timeout);
      const rseq = h[0] | (h[1] << 8), len = h[2] | (h[3] << 8) | (h[4] << 16);
      if (h[6] !== 0x0e || len > 1200) continue;
      const data = await this.link.read(len, timeout);
      const c = await this.link.read(2, timeout);
      if (jtagCrc([0x1b, ...h, ...data]) !== (c[0] | (c[1] << 8))) throw new UpdiError('Garbled answer from the UPDI bridge.');
      if (rseq === seq) return data;
    }
  }
  async ok(body, what, timeout) {
    const r = await this.cmd(body, timeout);
    if (r[0] === RSP.OK) return r;
    if (r[0] === RSP.NO_TARGET_POWER) throw new UpdiError('The chip does not answer over UPDI. Check the connection to the target and that it is powered.');
    if (r[0] === RSP.ILLEGAL_MCU_STATE) throw new UpdiError(`${what} failed: the chip is locked or not in programming mode (state 0x${(r[1] ?? 0).toString(16)}).`);
    throw new UpdiError(`${what} failed (0x${r[0].toString(16)}).`);
  }
  static memBody(cmd, type, addr, len, data = []) {
    return [cmd, type, len & 0xff, (len >> 8) & 0xff, 0, 0, addr & 0xff, (addr >> 8) & 0xff, (addr >> 16) & 0xff, 0, ...data];
  }
}

/**
 * Program a UPDI chip through a jtag2updi bridge on an open SerialLink at 19200 baud.
 * reopen(baud) switches the link's speed (the bridge changes speed after SIGN_ON).
 * fuses: { [index]: value } written after the flash, e.g. { 2: 0x01, 5: 0xC9, 8: 0x00 }.
 */
export async function flashUpdi(link, image, { mcu, fuses = {}, speed = 115200, reopen, log = () => {}, progress = () => {}, verify = true }) {
  const part = UPDI_PARTS[mcu];
  if (!part) throw new UpdiError(`Programming a ${mcu} over UPDI isn't supported yet.`);
  if (image.length > part.flashSize) throw new UpdiError('Sketch is larger than the chip flash.');
  let j = new Jtag2(link);
  // Sign on at 19200, the bridge's power-up speed.
  let signed = false;
  for (let i = 0; i < 10 && !signed; i++) {
    try { const r = await j.cmd([CMND.SIGN_ON], 400); signed = r[0] === RSP.SIGN_ON; }
    catch (e) { if (!(e instanceof TimeoutError)) throw e; link.flush(); await sleep(100); }
  }
  if (!signed) throw new UpdiError('The UPDI bridge did not answer. Check that the right board and port are selected.');
  log('JTAG ICE mkII sign-on message received');
  // Same order as avrdude -c jtag2updi: emulator mode, sync, speed, device descriptor, reset, program mode.
  await j.ok([CMND.SET_PARAM, 0x03, 0x06], 'Setting the programming mode');
  await j.ok([CMND.GET_SYNC], 'Synchronising');
  if (speed !== 19200 && BAUD_CODE[speed] && reopen) {
    await j.ok([CMND.SET_PARAM, 0x05, BAUD_CODE[speed]], 'Changing speed');
    await sleep(20);
    link = await reopen(speed); j = Object.assign(new Jtag2(link), { seq: j.seq });
  }
  // Device descriptor: only the page sizes matter to the bridge (offsets 244-246 of the body).
  const dd = new Array(299).fill(0); dd[0] = CMND.SET_DEVDESCR;
  dd[244] = part.page & 0xff; dd[245] = part.page >> 8; dd[246] = part.eepromPage;
  await j.ok(dd, 'Setting up the chip');
  await j.ok([CMND.RESET, 0x01], 'Resetting the chip');
  await j.ok([CMND.ENTER_PROGMODE], 'Entering programming mode');
  try {
    const sr = await j.cmd(Jtag2.memBody(CMND.READ_MEM, MTYPE.SIGN, part.signature, 3));
    if (sr[0] !== RSP.MEMORY) throw new UpdiError('Could not read the chip signature.');
    const sig = sr.slice(1, 4);
    log(`Device signature = ${hex2(sig)}`);
    if (!part.sig.every((v, i) => v === sig[i])) throw new UpdiError(`The chip reports signature ${hex2(sig)}, which isn't ${mcu.toUpperCase()}. Check the board you picked.`);
    log('erasing chip');
    await j.ok([CMND.XMEGA_ERASE, 0x00, 0, 0, 0, 0], 'Chip erase', 5000);
    const list = [];
    for (let a = 0; a < image.length; a += part.page) {
      const p = new Uint8Array(part.page).fill(0xff); p.set(image.subarray(a, a + part.page));
      if (p.some((x) => x !== 0xff)) list.push({ addr: a, data: p });
    }
    const total = list.length * (verify ? 2 : 1); let done = 0;
    for (const p of list) {
      await j.ok(Jtag2.memBody(CMND.WRITE_MEM, MTYPE.FLASH, part.flash + p.addr, part.page, [...p.data]), 'Writing flash');
      progress(++done / total, 'Writing');
    }
    if (verify) {
      for (const p of list) {
        const r = await j.cmd(Jtag2.memBody(CMND.READ_MEM, MTYPE.FLASH, part.flash + p.addr, part.page));
        if (r[0] !== RSP.MEMORY) throw new UpdiError('Reading flash back failed.');
        for (let i = 0; i < part.page; i++) if (r[1 + i] !== p.data[i]) throw new UpdiError(`Verification error at 0x${(p.addr + i).toString(16)}.`);
        progress(++done / total, 'Reading');
      }
    }
    for (const [n, v] of Object.entries(fuses)) {
      await j.ok(Jtag2.memBody(CMND.WRITE_MEM, MTYPE.FUSE, part.fuses + Number(n), 1, [v]), `Writing fuse ${n}`);
      const r = await j.cmd(Jtag2.memBody(CMND.READ_MEM, MTYPE.FUSE, part.fuses + Number(n), 1));
      if (r[0] !== RSP.MEMORY || r[1] !== v) throw new UpdiError(`Fuse ${n} didn't stick (wrote 0x${v.toString(16)}, read 0x${(r[1] ?? 0).toString(16)}).`);
      log(`fuse${n} 0x${v.toString(16).padStart(2, '0')} written and verified`);
    }
  } finally {
    try { await j.cmd([CMND.LEAVE_PROGMODE]); await j.cmd([CMND.RESET, 0x01]); await j.cmd([CMND.GO]); await j.cmd([CMND.SIGN_OFF], 500); } catch {}
  }
  return { bytes: image.length, link };
}
