// ESP32 / ESP8266 upload through Espressif's esptool-js.
import { md5hex } from './md5.js';
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function flashEsp(port, images, { speed = 921600, log = () => {}, progress = () => {} }) {
  const { ESPLoader, Transport } = await import(new URL('../../vendor/esptool.js', import.meta.url).href);
  const transport = new Transport(port, false);
  const terminal = {
    clean() {},
    writeLine(s) { if (s && s.trim()) log(s.trim()); },
    write(s) { if (s && s.trim()) log(s.trim()); },
  };
  const loader = new ESPLoader({ transport, baudrate: Math.min(speed, 921600), romBaudrate: 115200, terminal, debugLogging: false });
  try {
    const chip = await loader.main();
    log(`Connected to ${chip}`);
    const fileArray = images.map((im) => ({ address: im.address, data: b64(im.data) }));
    const total = fileArray.reduce((a, f) => a + f.data.length, 0);
    const before = fileArray.map((_, i) => fileArray.slice(0, i).reduce((a, f) => a + f.data.length, 0));
    await loader.writeFlash({
      fileArray, flashSize: 'keep', flashMode: 'keep', flashFreq: 'keep', eraseAll: false, compress: true, calculateMD5Hash: md5hex,
      reportProgress: (i, written, size) => progress((before[i] + (written / size) * fileArray[i].data.length) / total, 'Writing'),
    });
    // esptool-js 0.7 only releases RTS here; esptool.py pulls EN low first (RTS on), then
    // releases it, which is what actually restarts the board. Do it the esptool.py way.
    log('Hard resetting via RTS pin...');
    const usbOtg = await loader.usesUsbOtg?.().catch(() => false);
    await transport.setRTS(true);
    await new Promise((r) => setTimeout(r, usbOtg ? 200 : 100));
    await transport.setRTS(false);
    if (usbOtg) await new Promise((r) => setTimeout(r, 200));
    return { bytes: total };
  } finally {
    try { await transport.disconnect(); } catch {}
  }
}
