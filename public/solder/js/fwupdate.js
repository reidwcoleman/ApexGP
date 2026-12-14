// Tools › Firmware Updater and Tools › Upload SSL Root Certificates, done the way Arduino's
// fwuploader plugins do them:
//   NINA boards (MKR WiFi 1010, Nano 33 IoT, Nano RP2040 Connect): upload the plugin's "commands"
//     sketch, which bridges to the NINA module's ESP32 boot ROM, then flash through it with the
//     plugin's packet protocol (firmware at 0x0, certificates as PEM at 0x10000).
//   UNO R4 WiFi: upload its commands sketch, ask it (9600 baud, "r\n\r") to restart the ESP32-S3
//     into its boot ROM, then flash with esptool (firmware at 0x0, certificate bundle at 0x3C0000).
import { SerialLink, sleep, TimeoutError } from './flash/link.js';
import { md5 } from './flash/md5.js';
import { flashEsp } from './flash/esp.js';
import { uploadWeb, usbKey } from './upload.js';

const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
export const FW_BOARDS = {
  'arduino:samd:mkrwifi1010': { kind: 'nina', plan: { method: 'samba', touch1200: true, waitForPort: true, offset: 0x2000 } },
  'arduino:samd:nano_33_iot': { kind: 'nina', plan: { method: 'samba', touch1200: true, waitForPort: true, offset: 0x2000 } },
  'arduino:mbed_nano:nanorp2040connect': { kind: 'nina', plan: { method: 'uf2', touch1200: true, uf2Family: 'rp2040' } },
  'arduino:renesas_uno:unor4wifi': { kind: 'r4', plan: { method: 'samba', touch1200: true, waitForPort: false, offset: 0x4000 } },
};

// ---- the NINA plugin's packet protocol (commands sketch at 1 000 000 baud) ----
class Nina {
  constructor(link) { this.link = link; }
  async send(cmd, address = 0, value = 0, payload = new Uint8Array(0)) {
    const h = new Uint8Array(11), dv = new DataView(h.buffer);
    h[0] = cmd; dv.setUint32(1, address); dv.setUint32(5, value); dv.setUint16(9, payload.length);
    const pkt = new Uint8Array(11 + payload.length); pkt.set(h); pkt.set(payload, 11);
    await this.link.write(pkt);
  }
  async ok(what, timeout = 30000) {
    const a = await this.link.read(2, timeout);
    if (a[0] !== 0x4f || a[1] !== 0x4b) throw new Error(`The WiFi module didn't confirm the ${what}.`);
  }
  async maxPayload() { await this.send(0x50); const r = await this.link.read(2, 5000); return (r[0] << 8) | r[1]; }
  async erase(addr, len) { await this.send(0x03, addr, len); await this.ok('erase', 60000); }
  async write(addr, data) { await this.send(0x02, addr, 0, data); await this.ok('write'); }
  async md5(len) { await this.send(0x04, 0, len); await this.ok('checksum', 60000); return this.link.read(16, 10000); }
}

async function flashNina(port, data, { address, verifyMd5, log, progress }) {
  const link = new SerialLink(port);
  await link.open(1000000);
  try {
    await sleep(2000);
    log('Restarting the WiFi module into its boot ROM');
    await link.write(new TextEncoder().encode('r'));
    await sleep(2000);
    link.flush();
    const nina = new Nina(link);
    const size = await nina.maxPayload();
    if (size < 1024) throw new Error(`The updater sketch reports a ${size}-byte payload (1024 is needed).`);
    let buf = data;
    if (address === 0x10000 && buf.length % size) { const p = new Uint8Array(Math.ceil(buf.length / size) * size); p.set(buf); buf = p; }
    await nina.erase(address, buf.length);
    for (let i = 0; i < buf.length; i += size) {
      await nina.write(address + i, buf.subarray(i, i + size));
      progress((i + size) / buf.length, 'Writing');
    }
    if (verifyMd5) {
      const got = await nina.md5(buf.length), want = md5(buf);
      if (!want.every((v, i) => v === got[i])) throw new Error('The firmware checksum doesn’t match: the update didn’t take. Try again.');
      log('Checksum verified');
    }
  } finally { await link.close(); }
}

// ---- UNO R4 WiFi: ESP32-S3 boot ROM through the commands sketch ----
async function r4ToRom(port, { log, askForBootPort }) {
  const before = new Set(await navigator.serial.getPorts());
  const link = new SerialLink(port);
  await link.open(9600);
  try {
    await sleep(1500);
    link.flush();
    await link.write(new TextEncoder().encode('v\n\r'));
    let version = '';
    try { const end = Date.now() + 2000; while (Date.now() < end && !/\n/.test(version)) version += String.fromCharCode((await link.read(1, 500))[0]); } catch (e) { if (!(e instanceof TimeoutError)) throw e; }
    if (version.trim()) log(`Current firmware: ${version.trim()}`);
    await link.write(new TextEncoder().encode('r\n\r'));
  } finally { await link.close(); }
  log('Waiting for the ESP32-S3 boot ROM...');
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    const ps = await navigator.serial.getPorts();
    const p = ps.find((x) => !before.has(x) && !x.readable) || ps.find((x) => x.getInfo().usbVendorId === 0x303a && !x.readable);
    if (p) return p;
    await sleep(250);
  }
  // Same USB identity as before (some hosts keep the port), or a new one Chrome hasn't seen yet.
  const same = (await navigator.serial.getPorts()).find((x) => usbKey(x.getInfo()) === usbKey(port.getInfo()) && !x.readable);
  return same || askForBootPort(0x303a);
}

/**
 * kind: 'firmware' | 'certs'
 * opts: { fqbn, port, api, print, setBar, verbose, askForBootPort, askPermission, version, urls, pem }
 * Returns the port the board is on afterwards.
 */
export async function updateModule(kind, opts) {
  const { fqbn, api, print, setBar } = opts;
  const board = FW_BOARDS[fqbn];
  if (!board) throw new Error('This board’s WiFi module can only be updated from the desktop IDE for now.');
  const log = (m) => print(m, 'dim');
  let phase = '';
  const progress = (f, label) => { if (label !== phase) { phase = label; } setBar(f); };
  // 1. what to write
  let payload, address, verifyMd5 = false;
  if (kind === 'firmware') {
    log('Downloading the firmware...');
    const fw = await api(`/api/fw/file?fqbn=${encodeURIComponent(fqbn)}&what=firmware&version=${encodeURIComponent(opts.version || '')}`);
    payload = b64(fw.data); address = 0; verifyMd5 = board.kind === 'nina';
    log(`${fw.module} firmware ${fw.version} (${payload.length} bytes)`);
  } else {
    log('Fetching root certificates...');
    const c = await api('/api/fw/certs', { urls: opts.urls || [], pem: opts.pem || '' });
    for (const r of c.roots) log(`  ${r.host}: ${r.subject}`);
    payload = b64(board.kind === 'r4' ? c.crt : c.pem); address = board.kind === 'r4' ? 0x3c0000 : 0x10000;
  }
  // 2. the commands sketch
  log('Uploading the updater sketch...');
  const cmd = await api(`/api/fw/file?fqbn=${encodeURIComponent(fqbn)}&what=commands`);
  const res = await uploadWeb({
    port: opts.port, plan: board.plan, bin: cmd.kind === 'bin' ? cmd.data : undefined, uf2: cmd.kind === 'uf2' ? cmd.data : undefined,
    print, setBar, verbose: opts.verbose, verify: true, askForBootPort: opts.askForBootPort, askPermission: opts.askPermission,
  });
  if (res.manual) throw new Error('Copy the downloaded file onto the board’s drive, then run the updater again.');
  let port = res.port || opts.port;
  await sleep(1500);
  // 3. flash the module
  if (board.kind === 'nina') {
    port = (await navigator.serial.getPorts()).find((p) => usbKey(p.getInfo()) === usbKey(port.getInfo()) && !p.readable) || port;
    log(kind === 'firmware' ? 'Writing the NINA firmware (about a minute)...' : 'Writing the certificates...');
    await flashNina(port, payload, { address, verifyMd5, log, progress });
  } else {
    const rom = await r4ToRom(port, { log, askForBootPort: opts.askForBootPort });
    log(kind === 'firmware' ? 'Writing the ESP32-S3 firmware...' : 'Writing the certificate bundle...');
    await flashEsp(rom, [{ address, data: toB64(payload) }], { speed: 115200, log, progress });
    const back = await (async () => { const end = Date.now() + 8000; while (Date.now() < end) { const p = (await navigator.serial.getPorts()).find((x) => usbKey(x.getInfo()) === usbKey(opts.port.getInfo())); if (p) return p; await sleep(250); } return null; })();
    port = back || opts.port;
  }
  setBar(null);
  return { port };
}
