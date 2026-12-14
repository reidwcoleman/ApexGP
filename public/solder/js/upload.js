// Uploading from the browser: picks the protocol for the board, handles resets, speed
// fall-backs and boards that change USB identity (Leonardo/Micro), and reports progress
// the way the desktop IDE's uploader does.
import { SerialLink, parseHex, sleep, NoSyncError, chipName, hex2 } from './flash/link.js';
import { flashStk500v1, flashStk500v2, flashAvr109 } from './flash/avr.js';
import { flashEsp } from './flash/esp.js';
import { burnBootloader, programFlash } from './flash/isp.js';

export const usbKey = (info) => `${(info?.usbVendorId ?? 0).toString(16).padStart(4, '0')}:${(info?.usbProductId ?? 0).toString(16).padStart(4, '0')}`;

// "Writing | ##### | 100% 0.41s" lines, one per phase.
function phaseReporter(print) {
  let phase = null, start = 0, last = -1;
  const bar = (f) => '#'.repeat(Math.round(f * 50)).padEnd(50, ' ');
  return {
    progress(frac, label, setBar) {
      if (label !== phase) {
        if (phase) print(`${phase.padEnd(9)} | ${bar(1)} | 100% ${((performance.now() - start) / 1000).toFixed(2)}s`, 'dim');
        phase = label; start = performance.now(); last = -1;
      }
      setBar?.(frac);
      const pct = Math.floor(frac * 100);
      if (pct !== last) last = pct;
    },
    end() {
      if (phase) print(`${phase.padEnd(9)} | ${bar(1)} | 100% ${((performance.now() - start) / 1000).toFixed(2)}s`, 'dim');
      phase = null;
    },
  };
}

async function waitForPort(match, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const ps = await navigator.serial.getPorts();
    const p = ps.find((x) => match(x) && !x.readable && !x.writable);
    if (p) return p;
    await sleep(150);
  }
  return null;
}

async function openLink(port, baud) {
  const link = new SerialLink(port);
  try { await link.open(baud); }
  catch (e) {
    throw new Error(/already open|in use|busy|InvalidState/i.test(`${e.name} ${e.message}`)
      ? 'The port is busy. Close the Serial Monitor in other tabs or programs (another IDE, Cura, a terminal) and try again.'
      : `Couldn’t open the port: ${e.message}`);
  }
  return link;
}

/**
 * opts: { port, plan, hex, images, print(text, cls), setBar(frac), verbose, verify,
 *         askForBootPort(vendorId) -> Promise<SerialPort>, onSpeedFallback(speed) }
 * Returns { port } - the port the board is on afterwards (Leonardo-style boards come back as a new one).
 */
export async function uploadWeb(opts) {
  const { plan, print, setBar, verbose } = opts;
  let { port } = opts;
  const vlog = (m) => { if (verbose) print(m, 'dim'); };
  const rep = phaseReporter(print);
  const progress = (f, label) => rep.progress(f, label, setBar);
  const t0 = performance.now();

  if (plan.method === 'esp') {
    print(`Connecting to the ${plan.chip?.toUpperCase?.() || 'ESP'} board…`, 'dim');
    await flashEsp(port, opts.images, { speed: plan.speed, log: (m) => print(m, 'dim'), progress });
    rep.end();
    print(`Hard resetting via RTS pin...`, 'dim');
    return { port };
  }

  const image = parseHex(opts.hex);
  const label = { stk500v1: 'arduino', stk500v2: 'wiring', avr109: 'avr109' }[plan.method];
  vlog(`Using programmer: ${label}, port speed ${plan.speed}, part ${plan.mcu}`);

  if (plan.method === 'avr109') {
    const boot = await enterBootloader(port, opts, vlog);
    const link = await openLink(boot, 57600);
    try {
      await flashAvr109(link, image, { mcu: plan.mcu, log: (m) => (/signature/i.test(m) ? print(m.replace('Chip signature', 'Device signature ='), 'dim') : vlog(m)), progress, verify: opts.verify !== false });
    } finally { await link.close(); }
    rep.end();
    // The sketch comes back as the usual USB device; follow it so the monitor and the next upload work.
    const back = await waitForPort((p) => usbKey(p.getInfo()) === usbKey(port.getInfo()), 7000);
    if (back) port = back;
  } else {
    const fn = plan.method === 'stk500v2' ? flashStk500v2 : flashStk500v1;
    // Nano clones ship with either bootloader: try the other common speed right after a miss,
    // then the chosen speed once more (a board that was slow to reset).
    const alt = plan.speed === 57600 ? 115200 : 57600;
    const tries = plan.method === 'stk500v1' ? [plan.speed, alt, plan.speed] : [plan.speed, plan.speed];
    let done = false, lastErr;
    for (const [n, speed] of tries.entries()) {
      const link = await openLink(port, speed);
      try {
        vlog(`Resetting the board (attempt ${n + 1}, ${speed} baud)`);
        await fn(link, image, {
          mcu: plan.mcu, progress, verify: opts.verify !== false,
          log: (m) => { if (/signature/i.test(m)) print(m.replace('Chip signature', 'Device signature ='), 'dim'); else if (!/^Resetting/.test(m)) vlog(m); },
        });
        done = true;
        if (speed !== plan.speed) opts.onSpeedFallback?.(speed);
      } catch (e) {
        lastErr = e;
        if (!(e instanceof NoSyncError)) throw e;
        vlog(`No answer from the bootloader at ${speed} baud.`);
      } finally { await link.close(); }
      if (done) break;
      await sleep(250);
    }
    if (!done) {
      throw new Error(lastErr instanceof NoSyncError
        ? 'The board did not answer (not in sync). Check that the right board and port are selected, that the USB cable carries data, and that nothing else is using the port.'
        : lastErr?.message || 'Upload failed.');
    }
    rep.end();
  }
  print(`${image.length} bytes of flash ${opts.verify !== false ? 'verified' : 'written'} in ${((performance.now() - t0) / 1000).toFixed(1)}s.`, 'dim');
  return { port };
}

// 32u4 boards: opening at 1200 baud and closing drops them into the bootloader, which appears
// as a different USB device for about 8 seconds.
async function enterBootloader(port, opts, vlog) {
  const before = new Set(await navigator.serial.getPorts());
  const info = port.getInfo();
  vlog('Forcing reset using 1200bps open/close on port');
  try { await port.open({ baudRate: 1200 }); await port.setSignals({ dataTerminalReady: false }); await sleep(50); await port.close(); } catch {}
  const isBoot = (p) => { const i = p.getInfo(); return i.usbVendorId === info.usbVendorId && usbKey(i) !== usbKey(info); };
  vlog('Waiting for upload port...');
  let boot = await waitForPort((x) => isBoot(x) || (!before.has(x) && x !== port), 3000);
  if (!boot) {
    // Already in the bootloader (a second upload right after a failed one), or never allowed yet.
    boot = await opts.askForBootPort(info.usbVendorId);
  }
  vlog(`Upload port found: ${usbKey(boot.getInfo())}`);
  await sleep(200);
  return boot;
}

// Burn Bootloader / Upload Using Programmer through a serial ISP programmer on `port`.
// opts: { port, speed, kind: 'burn'|'program', mcu, image, bootloader, print, setBar, verbose, verify }
export async function ispWeb(opts) {
  const { print, setBar, verbose } = opts;
  const rep = phaseReporter(print);
  const progress = (f, label) => rep.progress(f, label, setBar);
  const t0 = performance.now();
  if (verbose) print(`Using programmer: stk500v1 at ${opts.speed} baud, part ${opts.mcu}`, 'dim');
  const link = await openLink(opts.port, opts.speed);
  try {
    const log = (m) => { if (/signature|written|erasing/i.test(m) || verbose) { rep.end(); print(m, 'dim'); } };
    if (opts.kind === 'burn') await burnBootloader(link, { mcu: opts.mcu, bootloader: opts.bootloader, image: opts.image, log, progress, verify: opts.verify !== false });
    else await programFlash(link, opts.image, { mcu: opts.mcu, log, progress, verify: opts.verify !== false });
  } finally { await link.close(); }
  rep.end();
  print(`Done in ${((performance.now() - t0) / 1000).toFixed(1)}s.`, 'dim');
}

export { chipName, hex2 };
