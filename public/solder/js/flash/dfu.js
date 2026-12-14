// USB DFU 1.1 and ST's DfuSe extension over WebUSB, as dfu-util does them: the UNO R4 Minima,
// Portenta H7, Giga R1, Nicla, Opta and STM32 boards in DFU mode.
export class DfuError extends Error {}

const REQ = { DNLOAD: 1, UPLOAD: 2, GETSTATUS: 3, CLRSTATUS: 4, GETSTATE: 5, ABORT: 6 };
const STATE = { appIDLE: 0, appDETACH: 1, dfuIDLE: 2, dfuDNLOAD_SYNC: 3, dfuDNBUSY: 4, dfuDNLOAD_IDLE: 5, dfuMANIFEST_SYNC: 6, dfuMANIFEST: 7, dfuMANIFEST_WAIT_RESET: 8, dfuUPLOAD_IDLE: 9, dfuERROR: 10 };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The DFU interfaces (one per alt setting) of a USB device, with the functional descriptor. */
export async function dfuInterfaces(device) {
  const out = [];
  for (const conf of device.configurations) {
    for (const intf of conf.interfaces) {
      for (const alt of intf.alternates) {
        if (alt.interfaceClass === 0xfe && alt.interfaceSubclass === 0x01) {
          out.push({ configuration: conf.configurationValue, interface: intf.interfaceNumber, alternate: alt.alternateSetting, name: alt.interfaceName || '', protocol: alt.interfaceProtocol });
        }
      }
    }
  }
  return out;
}

// wTransferSize and manifestation tolerance from the DFU functional descriptor (type 0x21).
async function functional(device, configIndex = 0) {
  try {
    const head = await device.controlTransferIn({ requestType: 'standard', recipient: 'device', request: 6, value: (2 << 8) | configIndex, index: 0 }, 9);
    const total = head.data.getUint16(2, true);
    const full = await device.controlTransferIn({ requestType: 'standard', recipient: 'device', request: 6, value: (2 << 8) | configIndex, index: 0 }, total);
    const d = new Uint8Array(full.data.buffer);
    for (let i = 0; i < d.length; i += d[i]) {
      if (!d[i]) break;
      if (d[i + 1] === 0x21 && d[i] >= 7) return { attributes: d[i + 2], transferSize: d[i + 5] | (d[i + 6] << 8) };
    }
  } catch {}
  return { attributes: 0x0b, transferSize: 1024 };
}

class Dfu {
  constructor(device, intf) { this.d = device; this.intf = intf; }
  out(request, value, data) {
    return this.d.controlTransferOut({ requestType: 'class', recipient: 'interface', request, value, index: this.intf.interface }, data);
  }
  async in(request, length) {
    const r = await this.d.controlTransferIn({ requestType: 'class', recipient: 'interface', request, value: 0, index: this.intf.interface }, length);
    if (r.status !== 'ok') throw new DfuError(`DFU request ${request} failed (${r.status}).`);
    return new Uint8Array(r.data.buffer);
  }
  async status() {
    const s = await this.in(REQ.GETSTATUS, 6);
    return { status: s[0], poll: s[1] | (s[2] << 8) | (s[3] << 16), state: s[4] };
  }
  async waitIdle(okStates) {
    for (let i = 0; i < 2000; i++) {
      const s = await this.status();
      if (s.state === STATE.dfuERROR || s.status !== 0) throw new DfuError(`The board reported a DFU error (status ${s.status}).`);
      if (okStates.includes(s.state)) return s;
      await sleep(Math.min(Math.max(s.poll, 1), 2000));
    }
    throw new DfuError('The board stayed busy.');
  }
  async clear() {
    const s = await this.status().catch(() => null);
    if (s?.state === STATE.dfuERROR) await this.out(REQ.CLRSTATUS, 0);
    else if (s && s.state !== STATE.dfuIDLE) await this.out(REQ.ABORT, 0);
  }
  async dnload(block, data) { await this.out(REQ.DNLOAD, block, data); }
  // DfuSe special commands go in block 0.
  async dfuseCommand(cmd, addr) {
    const b = addr == null ? new Uint8Array([cmd]) : new Uint8Array([cmd, addr & 0xff, (addr >> 8) & 0xff, (addr >> 16) & 0xff, (addr >>> 24) & 0xff]);
    await this.dnload(0, b);
    await this.waitIdle([STATE.dfuDNLOAD_IDLE]);
  }
}

/**
 * Download `bin` to the board.
 * opts: { alt = 0, dfuse: { address, leave, erasePage } | null, log, progress }
 */
export async function flashDfu(device, bin, { alt = 0, dfuse = null, log = () => {}, progress = () => {} }) {
  await device.open();
  try {
    const intfs = await dfuInterfaces(device);
    const intf = intfs.find((x) => x.alternate === alt) || intfs[0];
    if (!intf) throw new DfuError('This USB device has no DFU interface.');
    if (device.configuration?.configurationValue !== intf.configuration) await device.selectConfiguration(intf.configuration);
    await device.claimInterface(intf.interface);
    if (intf.alternate) await device.selectAlternateInterface(intf.interface, intf.alternate);
    const fd = await functional(device);
    const xfer = fd.transferSize || 1024;
    log(`DFU interface: ${intf.name || `alt ${intf.alternate}`}, transfer size ${xfer}`);
    const dfu = new Dfu(device, intf);
    await dfu.clear();
    let block = 0;
    if (dfuse) {
      // Erase the pages the image covers, then point the write at the start address.
      const page = dfuse.erasePage || 2048;
      const first = Math.floor(dfuse.address / page) * page;
      const pagesToErase = Math.ceil((dfuse.address + bin.length - first) / page);
      for (let i = 0; i < pagesToErase; i++) { await dfu.dfuseCommand(0x41, first + i * page); progress((i + 1) / pagesToErase, 'Erasing'); }
      await dfu.dfuseCommand(0x21, dfuse.address);
      block = 2;
    }
    const n = Math.ceil(bin.length / xfer);
    for (let i = 0; i < n; i++) {
      await dfu.dnload(block + i, bin.subarray(i * xfer, (i + 1) * xfer));
      await dfu.waitIdle([STATE.dfuDNLOAD_IDLE]);
      progress((i + 1) / n, 'Writing');
    }
    log(`Wrote ${bin.length} bytes`);
    if (dfuse) {
      if (dfuse.leave !== false) {
        await dfu.dfuseCommand(0x21, dfuse.address);
        await dfu.dnload(0, new Uint8Array(0));
        try { await dfu.status(); } catch {} // the chip leaves DFU mode and starts the sketch
      }
    } else {
      await dfu.dnload(block + n, new Uint8Array(0));
      // Boards often drop off the bus as they manifest and restart: that is success.
      try { await dfu.waitIdle([STATE.dfuIDLE, STATE.dfuMANIFEST, STATE.dfuMANIFEST_WAIT_RESET]); } catch {}
      if (!(fd.attributes & 0x04)) { try { await device.reset(); } catch {} }
    }
    log('Done. The board restarts with the new sketch.');
    return { bytes: bin.length };
  } finally {
    try { await device.close(); } catch {}
  }
}
