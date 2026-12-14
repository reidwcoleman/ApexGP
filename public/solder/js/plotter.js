// Serial Plotter: plots numbers from lines like "12 40", "a:1,b:2", "t=3\tv=4".
const COLORS = ['#0072B2', '#D55E00', '#009E73', '#E69F00', '#CC79A7', '#56B4E9', '#F0E442', '#000000'];
const DARK = ['#56B4E9', '#E69F00', '#3fae98', '#F0E442', '#CC79A7', '#ef7a6d', '#7fcbcd', '#ffffff'];

export function parseValues(line) {
  const out = [];
  const parts = line.trim().split(/[\s,;]+/).filter(Boolean);
  let idx = 0;
  for (const p of parts) {
    const m = p.match(/^([A-Za-z_][\w.\-]*)[:=](-?[\d.]+(?:e[-+]?\d+)?)$/i);
    if (m) { out.push([m[1], parseFloat(m[2])]); continue; }
    const v = Number(p);
    if (Number.isFinite(v)) out.push([`value ${++idx}`, v]);
  }
  return out;
}

export class Plotter {
  constructor(canvas, legend, { points = 500 } = {}) {
    this.canvas = canvas; this.legend = legend; this.points = points;
    this.series = new Map(); this.hidden = new Set(); this.paused = false; this.interpolate = true; this.dirty = true;
    const tick = () => { if (this.dirty) { this.dirty = false; this.draw(); } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    new ResizeObserver(() => { this.dirty = true; }).observe(canvas);
  }
  push(line) {
    if (this.paused) return;
    const vals = parseValues(line);
    if (!vals.length) return;
    for (const [name, v] of vals) {
      if (!this.series.has(name)) { if (this.series.size >= 8) continue; this.series.set(name, []); this.legendDirty = true; }
      const a = this.series.get(name); a.push(v); if (a.length > this.points) a.shift();
    }
    this.dirty = true;
  }
  clear() { this.series.clear(); this.hidden.clear(); this.legendDirty = true; this.dirty = true; }
  renderLegend(colors) {
    this.legend.innerHTML = '';
    let i = 0;
    for (const name of this.series.keys()) {
      const c = colors[i++ % colors.length];
      const l = document.createElement('label'); if (this.hidden.has(name)) l.className = 'off';
      l.innerHTML = `<input type="checkbox" ${this.hidden.has(name) ? '' : 'checked'} hidden><i style="background:${c}"></i><span></span><b></b>`;
      l.querySelector('span').textContent = name;
      l.onclick = (e) => { e.preventDefault(); if (this.hidden.has(name)) this.hidden.delete(name); else this.hidden.add(name); this.legendDirty = true; this.dirty = true; };
      this.legend.append(l);
    }
    this.legendDirty = false;
  }
  draw() {
    const c = this.canvas; if (!c.offsetParent) return;
    const dark = document.body.classList.contains('theme-dark');
    const colors = dark ? DARK : COLORS;
    if (this.legendDirty) this.renderLegend(colors);
    [...this.series.values()].forEach((a, i) => { const b = this.legend.children[i]?.querySelector('b'); if (b) b.textContent = a.length ? (+a.at(-1).toFixed(3)).toString() : ''; });
    const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const grid = dark ? '#2c353a' : '#ecf1f1', text = dark ? '#95a5a6' : '#7f8c8d';
    const visible = [...this.series].filter(([n]) => !this.hidden.has(n));
    const all = visible.flatMap(([, a]) => a);
    if (!all.length) {
      g.fillStyle = text; g.font = '13px "Open Sans", sans-serif'; g.textAlign = 'center';
      g.fillText(this.series.size ? 'All series are hidden.' : 'Print numbers with Serial.println() to see them plotted here.', w / 2, h / 2);
      return;
    }
    let lo = Math.min(...all), hi = Math.max(...all);
    if (lo === hi) { lo -= 1; hi += 1; }
    const pad = (hi - lo) * 0.06; lo -= pad; hi += pad;
    const L = 58, R = 14, T = 10, B = 22;
    const y = (v) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
    const x = (k) => L + (k / (this.points - 1)) * (w - L - R);
    g.font = '11px "Roboto Mono", Menlo, monospace'; g.textBaseline = 'middle';
    for (let i = 0; i <= 5; i++) {
      const v = lo + ((hi - lo) * i) / 5, yy = Math.round(y(v)) + 0.5;
      g.strokeStyle = grid; g.lineWidth = 1; g.beginPath(); g.moveTo(L, yy); g.lineTo(w - R, yy); g.stroke();
      g.fillStyle = text; g.textAlign = 'right';
      g.fillText(Math.abs(v) >= 10000 ? v.toExponential(1) : v.toFixed(Math.abs(hi - lo) < 10 ? 2 : 0), L - 8, yy);
    }
    g.textAlign = 'center';
    for (let k = 0; k <= this.points; k += 100) { g.fillStyle = text; g.fillText(String(k), x(k), h - 9); }
    let i = 0;
    for (const [name, a] of this.series) {
      const col = colors[i++ % colors.length];
      if (this.hidden.has(name)) continue;
      g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath();
      const off = this.points - a.length;
      a.forEach((v, k) => {
        const xx = x(k + off), yy = y(v);
        if (!k) g.moveTo(xx, yy);
        else if (this.interpolate) g.lineTo(xx, yy);
        else { g.lineTo(xx, y(a[k - 1])); g.lineTo(xx, yy); }
      });
      g.stroke();
    }
  }
}
