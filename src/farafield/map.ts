// Far Afield: a small slippy map on a canvas. Web-Mercator raster tiles (the OpenStreetMap
// standard layer, no key; CARTO's basemaps want a key now), drag to pan, wheel/pinch to zoom around the pointer, tap to drop the
// pin, endless sideways wrap. Also draws the reveal: answer flags, guess pins and the lines between.
const TILE = 256;
const tileUrl = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const TILE_PX = 256; // source image size

export interface LatLng { lat: number; lng: number }
export interface Pair { guess?: LatLng; answer: LatLng; label?: string; rival?: LatLng }
/** A country outline to tint: rings of [lng, lat]. */
export interface Shade { rings: number[][][]; fill: string; stroke: string }

const clampLat = (l: number) => Math.max(-85, Math.min(85, l));
// world pixel at zoom 0 (0..256)
function project(ll: LatLng) {
  const s = Math.sin((clampLat(ll.lat) * Math.PI) / 180);
  return { x: ((ll.lng + 180) / 360) * TILE, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE };
}
function unproject(x: number, y: number): LatLng {
  const n = Math.PI - (2 * Math.PI * y) / TILE;
  let lng = (x / TILE) * 360 - 180;
  lng = ((((lng + 180) % 360) + 360) % 360) - 180;
  return { lat: (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n))), lng };
}

export class WorldMap {
  readonly el: HTMLDivElement;
  private cv = document.createElement('canvas');
  private ctx = this.cv.getContext('2d')!;
  private cx = 128; // view centre, zoom-0 pixels
  private cy = 128;
  private z = 1.2;
  private zTarget?: { z: number; cx: number; cy: number };
  private tiles = new Map<string, HTMLImageElement | null>();
  private dirty = true;
  private w = 0;
  private h = 0;
  private dpr = 1;
  pin: LatLng | null = null;
  pairs: Pair[] = [];
  interactive = true;
  onPin?: (ll: LatLng) => void;
  private dropT = 0;
  private revealT = 0;
  private flagImg?: HTMLCanvasElement;

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'ff-map';
    this.el.append(this.cv);
    const attr = document.createElement('div');
    attr.className = 'ff-attr';
    attr.innerHTML = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors';
    this.el.append(attr);
    const zoom = document.createElement('div');
    zoom.className = 'ff-zoom';
    zoom.innerHTML = '<button aria-label="Zoom in">+</button><button aria-label="Zoom out">−</button>';
    zoom.children[0].addEventListener('click', (e) => { e.stopPropagation(); this.zoomAround(this.w / 2, this.h / 2, 1); });
    zoom.children[1].addEventListener('click', (e) => { e.stopPropagation(); this.zoomAround(this.w / 2, this.h / 2, -1); });
    this.el.append(zoom);
    this.bind();
    new ResizeObserver(() => this.resize()).observe(this.el);
    const loop = () => { this.tick(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  private get scale() { return 2 ** this.z; }

  private resize() {
    const r = this.el.getBoundingClientRect();
    this.dpr = Math.min(devicePixelRatio, 2);
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.max(1, Math.round(r.width * this.dpr));
    this.cv.height = Math.max(1, Math.round(r.height * this.dpr));
    this.cv.style.width = r.width + 'px';
    this.cv.style.height = r.height + 'px';
    this.clampView();
    this.dirty = true;
  }

  /** The zoom at which the world just fills the height. */
  private fillZoom() { return Math.max(0, Math.log2(Math.max(1, this.h) / TILE)); }
  /** A little further out is allowed, so pins spread right round the world still fit side by side. */
  private minZoom() { return Math.max(0, this.fillZoom() - (this.interactive ? 0 : 0.7)); }

  private clampView() {
    this.z = Math.max(this.minZoom(), Math.min(18, this.z));
    const half = this.h / 2 / this.scale;
    this.cy = half * 2 >= TILE ? TILE / 2 : Math.max(half, Math.min(TILE - half, this.cy));
    this.cx = ((this.cx % TILE) + TILE) % TILE;
  }

  /** screen px (css) -> zoom-0 world px */
  private toWorld(sx: number, sy: number) { return { x: this.cx + (sx - this.w / 2) / this.scale, y: this.cy + (sy - this.h / 2) / this.scale }; }
  /** zoom-0 world px -> screen px, picking the wrapped copy nearest the view centre */
  private toScreen(x: number, y: number, near = this.cx) {
    let dx = x - near;
    dx -= Math.round(dx / TILE) * TILE;
    return { x: this.w / 2 + (near + dx - this.cx) * this.scale, y: this.h / 2 + (y - this.cy) * this.scale };
  }

  zoomAround(sx: number, sy: number, dz: number, animate = true) {
    const nz = Math.max(this.minZoom(), Math.min(18, (this.zTarget?.z ?? this.z) + dz));
    const before = this.toWorld(sx, sy);
    const s = 2 ** nz;
    const cx = before.x - (sx - this.w / 2) / s, cy = before.y - (sy - this.h / 2) / s;
    if (animate) this.zTarget = { z: nz, cx, cy };
    else { this.z = nz; this.cx = cx; this.cy = cy; this.clampView(); }
    this.dirty = true;
  }

  private bind() {
    const c = this.cv;
    const pts = new Map<number, { x: number; y: number; x0: number; y0: number }>();
    let pinch: { d: number; z: number } | null = null;
    let moved = 0;
    const local = (e: PointerEvent | WheelEvent) => { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      const p = local(e);
      pts.set(e.pointerId, { ...p, x0: p.x, y0: p.y });
      if (pts.size === 1) moved = 0;
      this.zTarget = undefined;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: this.z }; }
    });
    c.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId);
      if (!p) return;
      const q = local(e);
      if (pts.size === 2 && pinch) {
        p.x = q.x; p.y = q.y;
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const nz = pinch.z + Math.log2(d / pinch.d);
        this.zoomAround(mid.x, mid.y, nz - this.z, false);
        moved += 10;
        return;
      }
      const dx = q.x - p.x, dy = q.y - p.y;
      p.x = q.x; p.y = q.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 4) { this.cx -= dx / this.scale; this.cy -= dy / this.scale; this.clampView(); this.dirty = true; c.classList.add('grab'); }
    });
    const up = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      c.classList.remove('grab');
      if (p && pts.size === 0 && moved <= 4 && this.interactive) {
        const w = this.toWorld(p.x, p.y);
        this.pin = unproject(w.x, w.y);
        this.dropT = performance.now();
        this.dirty = true;
        this.onPin?.(this.pin);
      }
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = null; });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = local(e);
      const dz = e.deltaMode === 1 ? -e.deltaY * 0.15 : -e.deltaY * 0.0045;
      this.zoomAround(p.x, p.y, Math.max(-1, Math.min(1, dz)), Math.abs(dz) >= 0.4);
    }, { passive: false });
  }

  /** Frame everything in `pts` (or the whole world). */
  fit(pts: LatLng[], pad = 60, animate = true, padBottom = pad, padRight = pad) {
    this.resize(); // the element may just have moved into a different-sized box
    if (!pts.length) { this.setView(20, 0, this.fillZoom() + 0.05, animate); return; }
    const pr = pts.map(project);
    // unwrap longitudes around the first point so a pair across the date line frames short
    const ref = pr[0].x;
    for (const p of pr) { p.x -= Math.round((p.x - ref) / TILE) * TILE; }
    const xs = pr.map((p) => p.x), ys = pr.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const spanX = Math.max(maxX - minX, 0.0004), spanY = Math.max(maxY - minY, 0.0004);
    const z = Math.min(Math.log2(Math.max(80, this.w - pad - padRight) / spanX), Math.log2(Math.max(80, this.h - pad - padBottom) / spanY), 16);
    // centre the points in what the bottom/right padding leaves free
    const zs = 2 ** Math.max(this.minZoom(), z);
    const cx = (minX + maxX) / 2 + (padRight - pad) / 2 / zs;
    const cy = (minY + maxY) / 2 + (padBottom - pad) / 2 / zs - 16 / zs; // pins stand ~34 px above their point
    if (animate) this.zTarget = { z: Math.max(this.minZoom(), z), cx, cy };
    else { this.z = z; this.cx = cx; this.cy = cy; this.clampView(); }
    this.dirty = true;
  }
  setView(lat: number, lng: number, z: number, animate = false) {
    const p = project({ lat, lng });
    if (animate) this.zTarget = { z, cx: p.x, cy: p.y };
    else { this.z = z; this.cx = p.x; this.cy = p.y; this.clampView(); }
    this.dirty = true;
  }
  reveal(pairs: Pair[]) { this.pairs = pairs; this.revealT = performance.now(); this.dirty = true; }
  clear() { this.pin = null; this.pairs = []; this.shades = []; this.dirty = true; }
  shades: Shade[] = [];
  shade(list: Shade[]) { this.shades = list; this.dirty = true; }
  /** colour of the player's own pin */
  pinColor = '#e2553a';
  rivalColor = '#7b4bd6';
  invalidate() { this.dirty = true; }

  private tile(z: number, x: number, y: number) {
    const k = `${z}/${x}/${y}`;
    if (this.tiles.has(k)) return this.tiles.get(k);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => { this.tiles.set(k, img); this.dirty = true; };
    img.onerror = () => this.tiles.set(k, null);
    img.src = tileUrl(z, x, y);
    this.tiles.set(k, undefined as any);
    if (this.tiles.size > 600) for (const key of [...this.tiles.keys()].slice(0, 150)) this.tiles.delete(key);
    return undefined;
  }

  private tick() {
    const now = performance.now();
    if (this.zTarget) {
      const t = this.zTarget;
      const k = 0.2;
      let dx = t.cx - this.cx;
      dx -= Math.round(dx / TILE) * TILE;
      this.z += (t.z - this.z) * k;
      this.cx += dx * k;
      this.cy += (t.cy - this.cy) * k;
      if (Math.abs(t.z - this.z) < 0.002 && Math.abs(dx) * this.scale < 0.3 && Math.abs(t.cy - this.cy) * this.scale < 0.3) { this.z = t.z; this.cx = t.cx; this.cy = t.cy; this.zTarget = undefined; }
      this.clampView();
      this.dirty = true;
    }
    const animating = now - this.dropT < 400 || now - this.revealT < 1600;
    if (!this.dirty && !animating) return;
    this.dirty = false;
    this.draw(now);
  }

  private draw(now: number) {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#aad3df'; // OpenStreetMap's sea
    ctx.fillRect(0, 0, this.w, this.h);
    const tz = Math.max(0, Math.min(18, Math.round(this.z + 0.15 + Math.log2(this.dpr) * 0.5)));
    const n = 2 ** tz;
    const ts = TILE * this.scale / n; // css px per tile
    const tl = this.toWorld(0, 0);
    const x0 = Math.floor((tl.x / TILE) * n), y0 = Math.max(0, Math.floor((tl.y / TILE) * n));
    const x1 = Math.floor((this.toWorld(this.w, 0).x / TILE) * n), y1 = Math.min(n - 1, Math.floor((this.toWorld(0, this.h).y / TILE) * n));
    ctx.imageSmoothingQuality = 'high';
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const wx = ((tx % n) + n) % n;
        const sx = this.w / 2 + ((tx / n) * TILE - this.cx) * this.scale;
        const sy = this.h / 2 + ((ty / n) * TILE - this.cy) * this.scale;
        const img = this.tile(tz, wx, ty);
        if (img) { ctx.drawImage(img, sx, sy, ts + 0.5, ts + 0.5); continue; }
        // a coarser tile stands in until this one arrives
        for (let up = 1; up <= 4 && tz - up >= 0; up++) {
          const pz = tz - up, f = 2 ** up;
          const px = Math.floor(wx / f), py = Math.floor(ty / f);
          const pimg = this.tiles.get(`${pz}/${px}/${py}`);
          if (pimg) {
            const sub = TILE_PX / f;
            ctx.drawImage(pimg, (wx % f) * sub, (ty % f) * sub, sub, sub, sx, sy, ts + 0.5, ts + 0.5);
            break;
          }
        }
      }

    for (const sh of this.shades) this.drawShade(sh);
    // reveal lines + markers
    const rt = Math.min(1, (now - this.revealT) / 900);
    const ease = 1 - (1 - rt) ** 3;
    for (const pr of this.pairs) {
      const a = project(pr.answer);
      const A = this.toScreen(a.x, a.y);
      if (pr.guess) {
        const g = project(pr.guess);
        const aw = this.cx + (A.x - this.w / 2) / this.scale; // the answer's on-screen copy
        const G = this.toScreen(g.x, g.y, aw);
        const Aa = A;
        const ex = G.x + (Aa.x - G.x) * ease, ey = G.y + (Aa.y - G.y) * ease;
        ctx.save();
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(23, 53, 43, 0.85)';
        ctx.setLineDash([2, 7]);
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(G.x, G.y); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.restore();
        this.drawPin(G.x, G.y, this.pinColor, 1);
      }
      if (pr.rival) {
        const g = project(pr.rival);
        const aw = this.cx + (A.x - this.w / 2) / this.scale;
        const G = this.toScreen(g.x, g.y, aw);
        const ex = G.x + (A.x - G.x) * ease, ey = G.y + (A.y - G.y) * ease;
        ctx.save();
        ctx.lineWidth = 3; ctx.globalAlpha = 0.85; ctx.strokeStyle = this.rivalColor; ctx.setLineDash([2, 7]); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(G.x, G.y); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.restore();
        this.drawPin(G.x, G.y, this.rivalColor, 1);
      }
      if (rt > 0.6 || !pr.guess) this.drawFlag(A.x, A.y, pr.label, Math.min(1, (rt - 0.6) / 0.4 || 1));
    }
    if (this.pin && !this.pairs.length) {
      const p = project(this.pin);
      const P = this.toScreen(p.x, p.y);
      const t = Math.min(1, (now - this.dropT) / 280);
      this.drawPin(P.x, P.y - (1 - t) * 18, this.pinColor, t);
    }
  }

  private drawShade(sh: Shade) {
    const { ctx } = this;
    ctx.save();
    ctx.beginPath();
    for (const ring of sh.rings) {
      let prev: number | null = null;
      ring.forEach(([lng, lat], i) => {
        const p = project({ lat, lng });
        // keep each ring on one copy of the world: unwrap from the vertex before
        const near = prev ?? this.cx;
        const P = this.toScreen(p.x, p.y, near);
        prev = this.cx + (P.x - this.w / 2) / this.scale;
        if (i === 0) ctx.moveTo(P.x, P.y); else ctx.lineTo(P.x, P.y);
      });
      ctx.closePath();
    }
    ctx.fillStyle = sh.fill; ctx.fill('evenodd');
    ctx.lineWidth = 2; ctx.strokeStyle = sh.stroke; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }

  private drawPin(x: number, y: number, col: string, a: number) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = Math.max(0.2, a);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(x, y, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-3, -9, -11, -13, -11, -22);
    ctx.arc(0, -22, 11, Math.PI, 0);
    ctx.bezierCurveTo(11, -13, 3, -9, 0, 0);
    ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -22, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
  }

  private drawFlag(x: number, y: number, label: string | undefined, a: number) {
    const { ctx } = this;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    const s = 0.7 + 0.3 * a;
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 0, 7, 2.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#17352b'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(1, -34); ctx.lineTo(22, -29); ctx.lineTo(1, -21); ctx.closePath();
    ctx.fillStyle = '#f4c542'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#17352b'; ctx.stroke();
    if (label) {
      ctx.font = '700 13px Barlow, system-ui, sans-serif';
      const w = ctx.measureText(label).width + 12;
      ctx.fillStyle = '#17352b';
      ctx.beginPath(); ctx.roundRect(-w / 2, 6, w, 20, 10); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 16.5);
    }
    ctx.restore();
  }
}
