// UF2: boards whose bootloader shows up as a USB drive (RP2040 "RPI-RP2", Adafruit UF2
// bootloaders). The firmware is copied onto the drive as a .uf2 file, the same thing as
// dragging it there in a file manager.
export const UF2_FAMILY = { rp2040: 0xe48bff56, rp2350: 0xe48bff59, samd21: 0x68ed2b88, samd51: 0x55114460, nrf52840: 0xada52840, esp32s2: 0xbfdd4eee, esp32s3: 0xc47e5767 };

/** Wrap a flat binary that starts at `base` into UF2 blocks (256-byte payloads). */
export function makeUf2(bin, base, family) {
  const n = Math.ceil(bin.length / 256);
  const out = new Uint8Array(n * 512);
  const dv = new DataView(out.buffer);
  for (let i = 0; i < n; i++) {
    const o = i * 512;
    dv.setUint32(o, 0x0a324655, true); dv.setUint32(o + 4, 0x9e5d5157, true);
    dv.setUint32(o + 8, family ? 0x2000 : 0, true);
    dv.setUint32(o + 12, base + i * 256, true); dv.setUint32(o + 16, 256, true);
    dv.setUint32(o + 20, i, true); dv.setUint32(o + 24, n, true); dv.setUint32(o + 28, family || 0, true);
    out.set(bin.subarray(i * 256, i * 256 + 256), o + 32);
    dv.setUint32(o + 508, 0x0ab16f30, true);
  }
  return out;
}

/** Check a UF2 file and say what it targets. */
export function readUf2(uf2) {
  const dv = new DataView(uf2.buffer, uf2.byteOffset, uf2.byteLength);
  if (uf2.length < 512 || uf2.length % 512 || dv.getUint32(0, true) !== 0x0a324655) throw new Error('Not a UF2 file.');
  return { blocks: uf2.length / 512, family: dv.getUint32(8, true) & 0x2000 ? dv.getUint32(28, true) : 0, start: dv.getUint32(12, true) };
}

/** Write the file onto a picked drive folder; INFO_UF2.TXT confirms it is a UF2 bootloader drive. */
export async function writeUf2ToDrive(dir, uf2, { name = 'NEW.UF2', log = () => {} } = {}) {
  let info = '';
  try { info = await (await (await dir.getFileHandle('INFO_UF2.TXT')).getFile()).text(); } catch {}
  if (!info) throw new Error(`“${dir.name}” isn’t a board in upload mode (no INFO_UF2.TXT). Pick the drive called RPI-RP2 (or similar) that appears when the board is in bootloader mode.`);
  log(info.split(/\r?\n/).filter(Boolean).slice(0, 2).join(' · '));
  const h = await dir.getFileHandle(name, { create: true });
  const w = await h.createWritable();
  await w.write(uf2);
  // Closing can fail as the board reboots the moment the copy completes: that is success.
  try { await w.close(); } catch {}
  return { bytes: uf2.length };
}
