// Uploading from the browser: picks the protocol for the board, handles resets, speed
// fall-backs and boards that change USB identity (Leonardo/Micro), and reports progress
// the way the desktop IDE's uploader does.
import { SerialLink, parseHex, sleep, NoSyncError, chipName, hex2 } from './flash/link.js';
import { flashStk500v1, flashStk500v2, flashAvr109 } from './flash/avr.js';
import { flashEsp } from './flash/esp.js';
import { burnBootloader, programFlash } from './flash/isp.js';
import { flashSamba } from './flash/samba.js';
import { flashUpdi } from './flash/updi.js';
import { flashDfu, dfuInterfaces } from './flash/dfu.js';
import { makeUf2, UF2_FAMILY, writeUf2ToDrive } from './flash/uf2.js';
import { flashTeensy } from './flash/teensy.js';

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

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

  if (plan.method === 'samba') return uploadSamba(opts, rep, progress, vlog, t0);
  if (plan.method === 'updi') return uploadUpdi(opts, rep, progress, vlog, t0);
  if (plan.method === 'dfu') return uploadDfu(opts, rep, progress, vlog, t0);
  if (plan.method === 'uf2') return uploadUf2(opts, rep, progress, vlog, t0);
  if (plan.method === 'teensy') return uploadTeensy(opts, rep, progress, vlog, t0);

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

const done = (opts, rep, t0, bytes, verb = 'written') => { rep.end(); opts.print(`${bytes} bytes ${verb} in ${((performance.now() - t0) / 1000).toFixed(1)}s.`, 'dim'); };
async function touch(port, baud, vlog) {
  vlog(`Forcing reset using ${baud}bps open/close on port`);
  try { await port.open({ baudRate: baud }); await port.setSignals({ dataTerminalReady: false }); await sleep(50); await port.close(); } catch {}
}
// After a 1200-baud touch the board either comes back as a new USB device (SAMD, Nano 33 BLE)
// or stays on the same one (UNO R4 WiFi, Nano Every: their USB chip does the reset).
async function bootloaderPort(port, plan, opts, vlog) {
  if (!plan.touch1200) return port;
  const before = new Set(await navigator.serial.getPorts());
  const info = port.getInfo();
  await touch(port, 1200, vlog);
  if (!plan.waitForPort) { await sleep(plan.method === 'updi' ? 600 : 1500); return port; }
  vlog('Waiting for upload port...');
  const isBoot = (p) => { const i = p.getInfo(); return i.usbVendorId === info.usbVendorId && usbKey(i) !== usbKey(info); };
  let boot = await waitForPort((x) => isBoot(x) || (!before.has(x) && x !== port), 4000);
  if (!boot) boot = await waitForPort((x) => x === port, 1500); // some boards keep their identity
  if (!boot) boot = await opts.askForBootPort(info.usbVendorId);
  vlog(`Upload port found: ${usbKey(boot.getInfo())}`);
  await sleep(300);
  return boot;
}
async function followBack(port, opts) {
  const back = await waitForPort((p) => usbKey(p.getInfo()) === usbKey(port.getInfo()), 8000);
  return back || port;
}

async function uploadSamba(opts, rep, progress, vlog, t0) {
  const { plan, print } = opts;
  const bin = b64(opts.bin);
  const boot = await bootloaderPort(opts.port, plan, opts, vlog);
  const link = await openLink(boot, 921600);
  try {
    await flashSamba(link, bin, { offset: plan.offset || 0x2000, verify: opts.verify !== false, progress, log: (m) => (/Device|Bootloader/.test(m) ? print(m, 'dim') : vlog(m)) });
  } finally { await link.close(); }
  done(opts, rep, t0, bin.length, opts.verify !== false ? 'written and verified' : 'written');
  return { port: boot !== opts.port ? await followBack(opts.port, opts) : opts.port };
}

async function uploadUpdi(opts, rep, progress, vlog, t0) {
  const { plan, print } = opts;
  const image = parseHex(opts.hex);
  const port = await bootloaderPort(opts.port, plan, opts, vlog);
  let link = await openLink(port, 19200);
  const reopen = async (baud) => { await link.close(); link = await openLink(port, baud); return link; };
  try {
    await flashUpdi(link, image, { mcu: plan.mcu, fuses: plan.fuses || {}, speed: plan.speed || 115200, reopen, verify: opts.verify !== false, progress, log: (m) => (/signature|fuse|erasing/i.test(m) ? (rep.end(), print(m, 'dim')) : vlog(m)) });
  } finally { await link.close(); }
  done(opts, rep, t0, image.length, opts.verify !== false ? 'written and verified' : 'written');
  return { port };
}

async function uploadDfu(opts, rep, progress, vlog, t0) {
  const { plan, print } = opts;
  if (!('usb' in navigator)) throw new Error('This browser can’t reach USB devices directly (WebUSB). Use Chrome or Edge.');
  const { vid, pid, appPid, alt, dfuse } = plan.dfu;
  const bin = b64(opts.bin);
  const known = await navigator.usb.getDevices();
  let dev = known.find((d) => d.vendorId === vid && d.productId === pid);
  if (!dev) {
    // Ask the running sketch to switch to DFU mode (DFU detach), or get the board already in DFU mode.
    const app = known.find((d) => d.vendorId === vid && d.productId === appPid);
    if (app) await dfuDetach(app, vlog);
    else if (plan.touch1200 && opts.port) await touch(opts.port, 1200, vlog);
    await sleep(1500);
    dev = (await navigator.usb.getDevices()).find((d) => d.vendorId === vid && d.productId === pid);
    if (!dev) {
      const picked = await opts.askPermission({ kind: 'usb', filters: [{ vendorId: vid, productId: pid }, ...(appPid ? [{ vendorId: vid, productId: appPid }] : [])], title: 'Allow the board in upload mode', body: 'The board is ready to receive the sketch over USB (DFU). Chrome needs you to allow it once. If it isn’t listed, double-press the board’s reset button and try again.' });
      if (picked.productId === appPid && appPid !== pid) {
        await dfuDetach(picked, vlog); await sleep(1500);
        dev = (await navigator.usb.getDevices()).find((d) => d.vendorId === vid && d.productId === pid)
          || await opts.askPermission({ kind: 'usb', filters: [{ vendorId: vid, productId: pid }], title: 'Allow the board in upload mode', body: 'The board switched to upload mode and appeared as a new USB device. Allow it once more.' });
      } else dev = picked;
    }
  }
  print(`Uploading over USB DFU (${usbKey({ usbVendorId: dev.vendorId, usbProductId: dev.productId })})...`, 'dim');
  await flashDfu(dev, bin, { alt, dfuse, progress, log: vlog });
  done(opts, rep, t0, bin.length);
  return { port: opts.port ? await followBack(opts.port, opts) : null };
}
async function dfuDetach(device, vlog) {
  try {
    await device.open();
    const run = (await dfuInterfaces(device)).find((i) => i.protocol === 1) || (await dfuInterfaces(device))[0];
    if (!run) return;
    await device.claimInterface(run.interface);
    vlog('Asking the board to switch to DFU mode');
    await device.controlTransferOut({ requestType: 'class', recipient: 'interface', request: 0, value: 1000, index: run.interface });
    try { await device.reset(); } catch {}
  } catch {} finally { try { await device.close(); } catch {} }
}

async function uploadUf2(opts, rep, progress, vlog, t0) {
  const { plan, print } = opts;
  const uf2 = opts.uf2 ? b64(opts.uf2) : makeUf2(b64(opts.bin), plan.offset || 0x10000000, UF2_FAMILY[plan.uf2Family || 'rp2040']);
  if (opts.port) await touch(opts.port, 1200, vlog); // a running sketch restarts into the USB-drive bootloader
  print('The board restarts as a USB drive (RPI-RP2). Pick that drive to copy the sketch onto it.', 'dim');
  const res = await opts.askPermission({ kind: 'drive', uf2, title: 'Copy the sketch to the board', body: 'The board is now a USB drive called <b>RPI-RP2</b>. Choose that drive and Solder copies the sketch onto it. (If the drive didn’t appear, hold the BOOTSEL button while plugging the board in.)' });
  if (res === 'downloaded') { rep.end(); print('Downloaded the .uf2 file: drag it onto the RPI-RP2 drive to finish.', 'warnl'); return { port: opts.port, manual: true }; }
  await writeUf2ToDrive(res, uf2, { log: (m) => print(m, 'dim') });
  progress(1, 'Writing');
  done(opts, rep, t0, uf2.length / 2, 'copied');
  return { port: opts.port ? await followBack(opts.port, opts) : null };
}

async function uploadTeensy(opts, rep, progress, vlog, t0) {
  const { plan, print } = opts;
  if (!('hid' in navigator)) throw new Error('This browser can’t reach Teensy boards (WebHID). Use Chrome or Edge.');
  let dev = (await navigator.hid.getDevices()).find((d) => d.vendorId === 0x16c0 && d.productId === 0x0478);
  if (!dev) {
    if (opts.port) await touch(opts.port, 134, vlog); // Teensy's serial reboot request
    await sleep(1200);
    dev = (await navigator.hid.getDevices()).find((d) => d.vendorId === 0x16c0 && d.productId === 0x0478)
      || await opts.askPermission({ kind: 'hid', filters: [{ vendorId: 0x16c0, productId: 0x0478 }], title: 'Allow the Teensy', body: 'The Teensy is in program mode (HalfKay). Chrome needs you to allow it once. If it isn’t listed, press the button on the Teensy.' });
  }
  print('Uploading to the Teensy (HalfKay)...', 'dim');
  const r = await flashTeensy(dev, opts.hex, { mcu: plan.mcu, progress, log: vlog });
  done(opts, rep, t0, r.bytes);
  return { port: opts.port ? await followBack(opts.port, opts) : null };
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
