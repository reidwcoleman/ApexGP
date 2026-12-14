// MD5, for checking what esptool's flasher stub reports back.
export function md5(bytes) {
  const K = new Uint32Array(64).map((_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32));
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
  const len = bytes.length, n = ((len + 8) >> 6) + 1;
  const m = new Uint32Array(n * 16);
  for (let i = 0; i < len; i++) m[i >> 2] |= bytes[i] << ((i % 4) * 8);
  m[len >> 2] |= 0x80 << ((len % 4) * 8);
  m[n * 16 - 2] = (len * 8) >>> 0; m[n * 16 - 1] = Math.floor(len / 2 ** 29);
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
  for (let o = 0; o < m.length; o += 16) {
    let [a, b, c, d] = [a0, b0, c0, d0];
    for (let i = 0; i < 64; i++) {
      let f, g; const r = i >> 4;
      if (r === 0) { f = (b & c) | (~b & d); g = i; } else if (r === 1) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
      else if (r === 2) { f = b ^ c ^ d; g = (3 * i + 5) % 16; } else { f = c ^ (b | ~d); g = (7 * i) % 16; }
      const t = d; d = c; c = b;
      const x = (a + f + K[i] + m[o + g]) | 0, s = S[r * 4 + (i % 4)];
      b = (b + ((x << s) | (x >>> (32 - s)))) | 0; a = t;
    }
    a0 = (a0 + a) | 0; b0 = (b0 + b) | 0; c0 = (c0 + c) | 0; d0 = (d0 + d) | 0;
  }
  const out = new Uint8Array(16); const dv = new DataView(out.buffer);
  [a0, b0, c0, d0].forEach((v, i) => dv.setUint32(i * 4, v, true));
  return out;
}
export const md5hex = (bytes) => [...md5(bytes)].map((x) => x.toString(16).padStart(2, '0')).join('');
