// AVR bootloader protocols, the same ones avrdude speaks:
//   stk500v1 - Optiboot (UNO, Nano, Pro Mini, Duemilanove)
//   stk500v2 - the "wiring" bootloader (Mega 2560)
//   avr109   - Caterina (Leonardo, Micro, other ATmega32u4 boards)
import { AVR, TimeoutError, NoSyncError, checkSignature, hex2, pages, sleep } from './link.js';

const OK = 0x14, INSYNC = 0x14, STK_OK = 0x10, EOP = 0x20;

// ---------------- STK500 v1 (Optiboot) ----------------
/**
 * Reset into the bootloader (a DTR/RTS pulse, like avrdude's "arduino" programmer) and get in
 * step with it. The chip takes 65 ms to start, then Optiboot flashes the LED for 0.4 s before it
 * reads anything, and can hold only two or three bytes meanwhile. So: one request once it is up,
 * and time to answer it. Asking again too soon leaves half a command behind, and the bootloader
 * takes the next one for a mistake and quits.
 */
export async function syncStk500v1(link, tries = 5) {
  await link.setSignals(false, false);
  await sleep(250);
  await link.setSignals(true, true);
  await sleep(120);
  link.flush();
  for (let i = 0; i < tries; i++) {
    await link.write([0x30, EOP]);
    try {
      const r = await link.read(2, i ? 300 : 650);
      if (r[0] === INSYNC && r[1] === STK_OK) { await sleep(30); link.flush(); return; }
    } catch (e) { if (!(e instanceof TimeoutError)) throw e; }
    await sleep(30); link.flush();
  }
  throw new NoSyncError('not in sync');
}
export async function flashStk500v1(link, image, { mcu, log = () => {}, progress = () => {}, verify = true }) {
  const chip = AVR[mcu] || AVR.atmega328p;
  if (image.length > chip.flash) throw new Error('Sketch is larger than the chip flash.');

  async function cmd(bytes, replyLen = 0, timeout = 1000) {
    await link.write([...bytes, EOP]);
    const head = await link.read(1, timeout);
    if (head[0] !== INSYNC) throw new Error(`Bootloader out of sync (got ${hex2(head)}).`);
    const data = replyLen ? await link.read(replyLen, timeout) : new Uint8Array();
    const tail = await link.read(1, timeout);
    if (tail[0] !== STK_OK) throw new Error(`Bootloader refused a command (got ${hex2(tail)}).`);
    return data;
  }

  log('Resetting the board…');
  await syncStk500v1(link);

  const sig = await cmd([0x75], 3);
  log(`Chip signature ${hex2(sig)}`);
  checkSignature(sig, mcu);
  await cmd([0x50]); // enter programming mode

  const list = pages(image, chip.page);
  const total = list.length * (verify ? 2 : 1);
  let done = 0;
  for (const p of list) {
    const w = p.addr >> 1;
    await cmd([0x55, w & 0xff, (w >> 8) & 0xff]);
    await cmd([0x64, (chip.page >> 8) & 0xff, chip.page & 0xff, 0x46, ...p.data], 0, 2000);
    progress(++done / total, 'Writing');
  }
  if (verify) {
    for (const p of list) {
      const w = p.addr >> 1;
      await cmd([0x55, w & 0xff, (w >> 8) & 0xff]);
      const got = await cmd([0x74, (chip.page >> 8) & 0xff, chip.page & 0xff, 0x46], chip.page, 2000);
      for (let i = 0; i < chip.page; i++) {
        if (p.addr + i < image.length && got[i] !== p.data[i]) throw new Error(`Verify failed at 0x${(p.addr + i).toString(16)}.`);
      }
      progress(++done / total, 'Verifying');
    }
  }
  await cmd([0x51]); // leave programming mode; Optiboot starts the sketch
  return { bytes: image.length };
}

// ---------------- STK500 v2 (Mega 2560 "wiring") ----------------
export async function flashStk500v2(link, image, { mcu, log = () => {}, progress = () => {}, verify = true }) {
  const chip = AVR[mcu] || AVR.atmega2560;
  if (image.length > chip.flash) throw new Error('Sketch is larger than the chip flash.');
  let seq = 0;

  async function msg(body, timeout = 1000) {
    const s = seq; seq = (seq + 1) & 0xff;
    const frame = [0x1b, s, (body.length >> 8) & 0xff, body.length & 0xff, 0x0e, ...body];
    frame.push(frame.reduce((a, b) => a ^ b, 0));
    await link.write(frame);
    // Skip any noise until a frame start.
    let b;
    const deadline = Date.now() + timeout;
    do { b = (await link.read(1, Math.max(1, deadline - Date.now())))[0]; } while (b !== 0x1b);
    const head = await link.read(4, timeout);
    if (head[0] !== s) throw new Error('Bootloader reply out of order.');
    const len = (head[1] << 8) | head[2];
    const data = await link.read(len, timeout);
    const ck = (await link.read(1, timeout))[0];
    const x = [0x1b, ...head, ...data].reduce((a, v) => a ^ v, 0);
    if (x !== ck) throw new Error('Bootloader reply checksum error.');
    if (data[0] !== body[0] || data[1] !== 0x00) throw new Error(`Bootloader refused command 0x${body[0].toString(16)}.`);
    return data;
  }

  log('Resetting the board…');
  await link.setSignals(false, false);
  await sleep(50);
  await link.setSignals(true, true);
  await sleep(100);
  link.flush();

  let id = null;
  for (let i = 0; i < 10 && !id; i++) {
    try {
      const r = await msg([0x01], 300);
      id = String.fromCharCode(...r.slice(3, 3 + r[2]));
    } catch (e) {
      if (!(e instanceof TimeoutError) && !/out of order|checksum/.test(e.message)) throw e;
      await sleep(50); link.flush(); seq = 0;
    }
  }
  if (!id) throw new NoSyncError('not in sync');
  log(`Bootloader ${id}`);

  await msg([0x10, 200, 100, 25, 32, 0, 0x53, 3, 0xac, 0x53, 0, 0]); // enter programming mode
  const sig = [];
  for (let i = 0; i < 3; i++) sig.push((await msg([0x1b, 4, 0x30, 0x00, i, 0x00]))[2]);
  log(`Chip signature ${hex2(sig)}`);
  checkSignature(sig, mcu);

  const ext = chip.flash > 131072;
  const loadAddr = (byteAddr) => {
    const w = (byteAddr >>> 1) | (ext ? 0x80000000 : 0);
    return msg([0x06, (w >>> 24) & 0xff, (w >>> 16) & 0xff, (w >>> 8) & 0xff, w & 0xff]);
  };

  const list = pages(image, chip.page);
  const total = list.length * (verify ? 2 : 1);
  let done = 0;
  for (const p of list) {
    await loadAddr(p.addr);
    await msg([0x13, (chip.page >> 8) & 0xff, chip.page & 0xff, 0xc1, 0x0a, 0x40, 0x4c, 0x20, 0x00, 0x00, ...p.data], 3000);
    progress(++done / total, 'Writing');
  }
  if (verify) {
    for (const p of list) {
      await loadAddr(p.addr);
      const r = await msg([0x14, (chip.page >> 8) & 0xff, chip.page & 0xff, 0x20], 3000);
      const got = r.slice(2, 2 + chip.page);
      for (let i = 0; i < chip.page; i++) {
        if (p.addr + i < image.length && got[i] !== p.data[i]) throw new Error(`Verify failed at 0x${(p.addr + i).toString(16)}.`);
      }
      progress(++done / total, 'Verifying');
    }
  }
  await msg([0x11, 1, 1]); // leave programming mode
  return { bytes: image.length };
}

// ---------------- AVR109 (Caterina, 32u4 boards) ----------------
// The caller handles the 1200-baud touch and opens the bootloader's port.
export async function flashAvr109(link, image, { mcu, log = () => {}, progress = () => {}, verify = true }) {
  const chip = AVR[mcu] || AVR.atmega32u4;
  if (image.length > chip.flash) throw new Error('Sketch is larger than the chip flash.');
  const CR = 0x0d;
  const expectCR = async (what, timeout = 1000) => {
    const r = await link.read(1, timeout);
    if (r[0] !== CR) throw new Error(`Bootloader refused ${what} (got ${hex2(r)}).`);
  };
  const ch = (c) => c.charCodeAt(0);

  link.flush();
  let idStr = '';
  for (let i = 0; i < 6 && !idStr; i++) {
    try { await link.write([ch('S')]); idStr = String.fromCharCode(...(await link.read(7, 500))); }
    catch (e) { if (!(e instanceof TimeoutError)) throw e; await sleep(200); link.flush(); }
  }
  if (!idStr) throw new NoSyncError('not in sync');
  log(`Bootloader ${idStr}`);

  await link.write([ch('b')]);
  const b = await link.read(3);
  const block = b[0] === ch('Y') ? (b[1] << 8) | b[2] : chip.page;

  await link.write([ch('s')]);
  const s = await link.read(3);
  const sig = [s[2], s[1], s[0]];
  log(`Chip signature ${hex2(sig)}`);
  checkSignature(sig, mcu);

  await link.write([ch('P')]); await expectCR('program mode');
  await link.write([ch('e')]); await expectCR('chip erase', 10000);

  const size = Math.min(block, chip.page);
  const list = pages(image, size);
  const total = list.length * (verify ? 2 : 1);
  let done = 0;
  for (const p of list) {
    const w = p.addr >> 1;
    await link.write([ch('A'), (w >> 8) & 0xff, w & 0xff]); await expectCR('address');
    await link.write([ch('B'), (size >> 8) & 0xff, size & 0xff, ch('F'), ...p.data]); await expectCR('page write', 2000);
    progress(++done / total, 'Writing');
  }
  if (verify) {
    for (const p of list) {
      const w = p.addr >> 1;
      await link.write([ch('A'), (w >> 8) & 0xff, w & 0xff]); await expectCR('address');
      await link.write([ch('g'), (size >> 8) & 0xff, size & 0xff, ch('F')]);
      const got = await link.read(size, 2000);
      for (let i = 0; i < size; i++) {
        if (p.addr + i < image.length && got[i] !== p.data[i]) throw new Error(`Verify failed at 0x${(p.addr + i).toString(16)}.`);
      }
      progress(++done / total, 'Verifying');
    }
  }
  await link.write([ch('L')]); await expectCR('leave program mode');
  await link.write([ch('E')]);
  try { await link.read(1, 500); } catch {}
  return { bytes: image.length };
}
