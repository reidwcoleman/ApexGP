// Serial Monitor: reads text lines from the board and sends what you type.
export class Monitor {
  constructor({ onText, onLine, onState }) {
    this.onText = onText; this.onLine = onLine; this.onState = onState;
    this.port = null; this.open = false; this.partial = '';
  }

  async start(port, baudRate) {
    await this.stop();
    this.port = port;
    await port.open({ baudRate, bufferSize: 16384 });
    // Most boards reset when the port opens; keep DTR up so they run normally.
    try { await port.setSignals({ dataTerminalReady: true, requestToSend: false }); } catch {}
    this.open = true;
    this.baud = baudRate;
    this.onState?.(true);
    this.reader = port.readable.getReader();
    this.writer = port.writable.getWriter();
    const dec = new TextDecoder();
    this.loop = (async () => {
      try {
        for (;;) {
          const { value, done } = await this.reader.read();
          if (done) break;
          const text = dec.decode(value, { stream: true });
          this.onText?.(text);
          this.partial += text;
          const parts = this.partial.split(/\r?\n/);
          this.partial = parts.pop();
          for (const l of parts) this.onLine?.(l);
          if (this.partial.length > 4096) { this.onLine?.(this.partial); this.partial = ''; }
        }
      } catch { /* unplugged */ }
      if (this.open) this.stop();
    })();
  }

  async send(text) {
    if (!this.open) throw new Error('Open the Serial Monitor first.');
    await this.writer.write(new TextEncoder().encode(text));
  }

  async stop() {
    if (!this.port || !this.open) { this.open = false; return; }
    this.open = false;
    try { await this.reader?.cancel(); } catch {}
    try { this.reader?.releaseLock(); } catch {}
    try { await this.loop; } catch {}
    try { this.writer?.releaseLock(); } catch {}
    try { await this.port.close(); } catch {}
    this.partial = '';
    this.onState?.(false);
  }
}

// Plotter: turns lines like "12 40", "a:1,b:2" or "1\t2" into named series.
export function parseValues(line) {
  const out = [];
  const parts = line.trim().split(/[\s,;]+/).filter(Boolean);
  let idx = 0;
  for (const p of parts) {
    const m = p.match(/^([A-Za-z_][\w.\-]*)[:=](-?[\d.]+(?:e[-+]?\d+)?)$/i);
    if (m) { out.push([m[1], parseFloat(m[2])]); continue; }
    const v = Number(p);
    if (p !== '' && Number.isFinite(v)) out.push([`value ${++idx}`, v]);
  }
  return out;
}
