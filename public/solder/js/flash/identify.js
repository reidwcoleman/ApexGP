// Asks a board's bootloader what chip it is, for boards whose USB chip doesn't say (CH340, FTDI,
// CP210x clones). Resets the board, as opening its port does anyway; nothing is written.
import { SerialLink, chipName, sleep } from './link.js';
import { syncStk500v1 } from './avr.js';

async function attempt(port, baud, talk) {
  const link = new SerialLink(port);
  await link.open(baud);
  try {
    return await talk(link);
  } catch { return null; } finally { await link.close(); await sleep(80); }
}
async function v1(link) {
  await syncStk500v1(link, 3);
  await link.write([0x75, 0x20]);
  const r = await link.read(5, 600);
  const chip = r[0] === 0x14 && r[4] === 0x10 ? chipName(r.subarray(1, 4)) : null;
  await link.write([0x51, 0x20]); // start the sketch again
  await link.read(2, 300).catch(() => {});
  return chip;
}
async function v2(link) {
  await link.setSignals(false, false); await sleep(100);
  await link.setSignals(true, true); await sleep(120);
  link.flush();
  for (let i = 0; i < 3; i++) {
    const f = [0x1b, i, 0, 1, 0x0e, 0x01]; f.push(f.reduce((a, b) => a ^ b, 0));
    await link.write(f);
    try { const r = await link.read(7, 300); if (r[0] === 0x1b && r[4] === 0x0e && r[5] === 0x01 && r[6] === 0) return 'atmega2560'; } catch {}
    link.flush();
  }
  return null;
}
/** { chip, speed, protocol } or null. */
export async function identifyAvr(port) {
  for (const [speed, protocol, talk] of [[115200, 'stk500v1', v1], [57600, 'stk500v1', v1], [115200, 'stk500v2', v2]]) {
    const chip = await attempt(port, speed, talk);
    if (chip) return { chip, speed, protocol };
  }
  return null;
}
