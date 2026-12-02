// Far Afield: the guessing map. The base is a vector map (MapLibre GL drawing OpenFreeMap's
// OpenStreetMap tiles: free, no key), crisp at every zoom, with place names in English where OSM has
// them. Over it sits a canvas this class owns: the camera, drag (with a fling), wheel / pinch /
// double-click zoom around the pointer, tap to drop the pin, endless sideways wrap, and the reveal
// (answer flags, guess pins, the lines between, country tints). MapLibre only follows the camera.
// If WebGL or the vector style is not available, the canvas draws OpenStreetMap's raster tiles itself.
import maplibregl from 'maplibre-gl';
import { chromebook } from '../core/chromebook';
import 'maplibre-gl/dist/maplibre-gl.css';

const TILE = 256;
const tileUrl = (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';

export interface LatLng { lat: number; lng: number }
/** Another player's guess on the reveal: its pin colour and a short name tag. */
export interface Other { at: LatLng; color: string; name: string }
export interface Pair { guess?: LatLng; answer: LatLng; label?: string; rival?: LatLng; others?: Other[] }
/** A country outline to tint: rings of [lng, lat]. */
export interface Shade { rings: number[][][]; fill: string; stroke: string }

const clampLat = (l: number) => Math.max(-85.05, Math.min(85.05, l));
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

const SVG = (d: string) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

export class WorldMap {
  readonly el: HTMLDivElement;
  private base = document.createElement('div');
  private ml: maplibregl.Map | null = null;
  private cv = document.createElement('canvas');
  private ctx = this.cv.getContext('2d')!;
  private cx = 128; // view centre, zoom-0 pixels
  private cy = 128;
  private z = 1.2;
  private zTarget?: { z: number; cx: number; cy: number };
  private fling?: { vx: number; vy: number; t: number };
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

  constructor() {
    this.el = document.createElement('div');
    this.el.className = 'ff-map';
    this.base.className = 'ff-mlbase';
    this.el.append(this.base, this.cv);
    const attr = document.createElement('div');
    attr.className = 'ff-attr';
    attr.innerHTML = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
    this.el.append(attr);
    const ctl = document.createElement('div');
    ctl.className = 'ff-zoom';
    ctl.innerHTML = `<button data-z="1" aria-label="Zoom in" title="Zoom in">${SVG('<path d="M12 5v14M5 12h14"/>')}</button><button data-z="-1" aria-label="Zoom out" title="Zoom out">${SVG('<path d="M5 12h14"/>')}</button><button data-z="0" class="ff-zworld" aria-label="Whole world" title="Whole world">${SVG('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>')}</button>`;
    ctl.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      const dz = Number(b.dataset.z);
      if (dz) this.zoomAround(this.w / 2, this.h / 2, dz);
      else this.fit([], 0, true);
    }));
    this.el.append(ctl);
    this.initGl();
    this.bind();
    new ResizeObserver(() => this.resize()).observe(this.el);
    const loop = () => { this.tick(); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }

  private initGl() {
    try {
      const ml = new maplibregl.Map({
        container: this.base, style: STYLE, interactive: false, attributionControl: false, renderWorldCopies: true,
        minZoom: -2, maxZoom: 19, center: [0, 20], zoom: 0, fadeDuration: 120, pixelRatio: Math.min(devicePixelRatio, chromebook() ? 1 : 2),
        maxTileCacheSize: 400, cancelPendingTileRequestsWhileZooming: false,
      });
      let loaded = false;
      ml.on('load', () => {
        loaded = true;
        // place names in English where OpenStreetMap has them (road numbers keep their own field)
        for (const l of ml.getStyle().layers) {
          if (l.type !== 'symbol') continue;
          const tf = ml.getLayoutProperty(l.id, 'text-field');
          if (tf && JSON.stringify(tf).includes('name')) ml.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]);
          // shop and amenity icons only clutter a guessing map
          if (/^poi/.test(l.id)) ml.setLayoutProperty(l.id, 'visibility', 'none');
        }
        this.el.classList.add('gl');
        this.dirty = true;
      });
      ml.on('error', (e) => { if (!loaded) { console.warn('[farafield] vector map failed, using raster tiles', e?.error); this.dropGl(); } });
      this.ml = ml;
    } catch (e) {
      console.warn('[farafield] no WebGL map, using raster tiles', e);
      this.ml = null;
    }
  }
  private dropGl() {
    try { this.ml?.remove(); } catch { /* gone */ }
    this.ml = null;
    this.el.classList.remove('gl');
    this.dirty = true;
  }

  private get scale() { return 2 ** this.z; }

  private resize() {
    const r = this.el.getBoundingClientRect();
    if (r.width === this.w && r.height === this.h && this.cv.width) return;
    this.dpr = Math.min(devicePixelRatio, chromebook() ? 1 : 2);
    this.w = r.width; this.h = r.height;
    this.cv.width = Math.max(1, Math.round(r.width * this.dpr));
    this.cv.height = Math.max(1, Math.round(r.height * this.dpr));
    this.cv.style.width = r.width + 'px';
    this.cv.style.height = r.height + 'px';
    this.ml?.resize();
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
    this.fling = undefined;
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
    // recent drag moves, for the fling
    let trail: { x: number; y: number; t: number }[] = [];
    let lastTap = { t: 0, x: 0, y: 0 };
    const local = (e: PointerEvent | WheelEvent | MouseEvent) => { const r = this.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      const p = local(e);
      pts.set(e.pointerId, { ...p, x0: p.x, y0: p.y });
      if (pts.size === 1) { moved = 0; trail = [{ ...p, t: e.timeStamp }]; }
      this.zTarget = undefined;
      this.fling = undefined;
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
        this.zoomAround(mid.x, mid.y, pinch.z + Math.log2(d / pinch.d) - this.z, false);
        moved += 10;
        trail = [];
        return;
      }
      const dx = q.x - p.x, dy = q.y - p.y;
      p.x = q.x; p.y = q.y;
      moved += Math.abs(dx) + Math.abs(dy);
      trail.push({ ...q, t: e.timeStamp });
      if (trail.length > 6) trail.shift();
      if (moved > 4) { this.cx -= dx / this.scale; this.cy -= dy / this.scale; this.clampView(); this.dirty = true; c.classList.add('grab'); }
    });
    const up = (e: PointerEvent) => {
      const p = pts.get(e.pointerId);
      pts.delete(e.pointerId);
      if (pts.size < 2) pinch = null;
      c.classList.remove('grab');
      if (!p || pts.size) return;
      if (moved > 4) {
        // let go mid-drag: glide on
        const a = trail[0], b = trail[trail.length - 1];
        const dt = b && a ? b.t - a.t : 0;
        if (dt > 8 && e.timeStamp - b.t < 60) {
          const vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
          if (Math.hypot(vx, vy) > 0.25) this.fling = { vx, vy, t: performance.now() };
        }
        return;
      }
      if (!this.interactive) return;
      // a second tap close by zooms in there (the pin follows)
      if (e.timeStamp - lastTap.t < 320 && Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < 24) this.zoomAround(p.x, p.y, 1);
      lastTap = { t: e.timeStamp, x: p.x, y: p.y };
      const w = this.toWorld(p.x, p.y);
      this.pin = unproject(w.x, w.y);
      this.dropT = performance.now();
      this.dirty = true;
      this.onPin?.(this.pin);
    };
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = null; c.classList.remove('grab'); });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = local(e);
      // a mouse wheel's notch zooms half a level, smoothly; a trackpad follows the fingers
      const notch = e.deltaMode === 1 || Math.abs(e.deltaY) >= 50;
      const dz = e.deltaMode === 1 ? -e.deltaY * 0.17 : notch ? -Math.sign(e.deltaY) * 0.5 : -e.deltaY * 0.012;
      this.zoomAround(p.x, p.y, Math.max(-1, Math.min(1, dz)), notch);
    }, { passive: false });
    // the keyboard, while the pointer is over the map
    let over = false;
    this.el.addEventListener('pointerenter', () => { over = true; });
    this.el.addEventListener('pointerleave', () => { over = false; });
    addEventListener('keydown', (e) => {
      if (!over || !this.el.isConnected || e.metaKey || e.ctrlKey) return;
      const k = e.key;
      if (k === '+' || k === '=') this.zoomAround(this.w / 2, this.h / 2, 1);
      else if (k === '-' || k === '_') this.zoomAround(this.w / 2, this.h / 2, -1);
      else return;
      e.stopPropagation();
    }, true);
  }

  /** Frame everything in `pts` (or the whole world). */
  fit(pts: LatLng[], pad = 60, animate = true, padBottom = pad, padRight = pad) {
    this.w = 0; this.resize(); // the element may just have moved into a different-sized box
    this.fling = undefined;
    // the whole world: the lived-in band (no giant Antarctica), as big as the box allows
    if (!pts.length) {
      const top = project({ lat: 75, lng: 0 }).y, bot = project({ lat: -58, lng: 0 }).y;
      const byH = Math.log2(this.h / (bot - top));
      // (a tall box crops the sides anyway: fit the band's height; a wide one shows the world across)
      const z = Math.max(this.fillZoom(), this.h > this.w ? byH : Math.min(byH, Math.log2(this.w / TILE) + 0.25));
      const cx = project({ lat: 0, lng: 12 }).x, cy = (top + bot) / 2;
      if (animate) this.zTarget = { z, cx, cy };
      else { this.z = z; this.cx = cx; this.cy = cy; this.clampView(); }
      this.dirty = true;
      return;
    }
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

  private lastT = performance.now();
  private tick() {
    const now = performance.now();
    const dt = Math.min(50, now - this.lastT);
    this.lastT = now;
    if (this.fling) {
      const f = this.fling;
      this.cx -= (f.vx * dt) / this.scale;
      this.cy -= (f.vy * dt) / this.scale;
      const k = Math.pow(0.0035, dt / 1000); // speed falls to ~1/3 in 0.2 s
      f.vx *= k; f.vy *= k;
      if (Math.hypot(f.vx, f.vy) < 0.02) this.fling = undefined;
      this.clampView();
      this.dirty = true;
    }
    if (this.zTarget) {
      const t = this.zTarget;
      const k = 1 - Math.pow(0.78, dt / 16.7);
      let dx = t.cx - this.cx;
      dx -= Math.round(dx / TILE) * TILE;
      this.z += (t.z - this.z) * k;
      this.cx += dx * k;
      this.cy += (t.cy - this.cy) * k;
      if (Math.abs(t.z - this.z) < 0.002 && Math.abs(dx) * this.scale < 0.3 && Math.abs(t.cy - this.cy) * this.scale < 0.3) { this.z = t.z; this.cx = t.cx; this.cy = t.cy; this.zTarget = undefined; }
      this.clampView();
      this.dirty = true;
    }
    const animating = now - this.dropT < 600 || now - this.revealT < 1600;
    if (!this.dirty && !animating) return;
    if (this.dirty && this.ml && this.w > 0) {
      const c = unproject(this.cx, this.cy);
      this.ml.jumpTo({ center: [c.lng, c.lat], zoom: this.z - 1 });
    }
    this.dirty = false;
    this.draw(now);
  }

  private drawTiles() {
    const { ctx } = this;
    ctx.fillStyle = '#aad3df'; // OpenStreetMap's sea
    ctx.fillRect(0, 0, this.w, this.h);
    const tz = Math.max(0, Math.min(18, Math.round(this.z + 0.15 + Math.log2(this.dpr) * 0.5)));
    const n = 2 ** tz;
    const ts = (TILE * this.scale) / n; // css px per tile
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
            const sub = 256 / f;
            ctx.drawImage(pimg, (wx % f) * sub, (ty % f) * sub, sub, sub, sx, sy, ts + 0.5, ts + 0.5);
            break;
          }
        }
      }
  }

  private draw(now: number) {
    const { ctx, dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.ml) ctx.clearRect(0, 0, this.w, this.h);
    else this.drawTiles();

    for (const sh of this.shades) this.drawShade(sh);
    // reveal lines + markers
    const rt = Math.min(1, (now - this.revealT) / 900);
    const ease = 1 - (1 - rt) ** 3;
    const line = (G: { x: number; y: number }, A: { x: number; y: number }, col: string) => {
      const ex = G.x + (A.x - G.x) * ease, ey = G.y + (A.y - G.y) * ease;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(G.x, G.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.lineWidth = 2.5; ctx.strokeStyle = col; ctx.setLineDash([1, 6]);
      ctx.beginPath(); ctx.moveTo(G.x, G.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.restore();
    };
    for (const pr of this.pairs) {
      const a = project(pr.answer);
      const A = this.toScreen(a.x, a.y);
      const aw = this.cx + (A.x - this.w / 2) / this.scale; // the answer's on-screen copy
      const others = (pr.others ?? []).map((o) => { const g = project(o.at); return { o, G: this.toScreen(g.x, g.y, aw) }; });
      for (const { o, G } of others) line(G, A, o.color);
      let G: { x: number; y: number } | null = null;
      if (pr.guess) { const g = project(pr.guess); G = this.toScreen(g.x, g.y, aw); line(G, A, '#17352b'); }
      let R: { x: number; y: number } | null = null;
      if (pr.rival) { const g = project(pr.rival); R = this.toScreen(g.x, g.y, aw); line(R, A, this.rivalColor); }
      for (const { o, G: P } of others) { this.drawPin(P.x, P.y, o.color, 1); this.drawTag(P.x, P.y - 40, o.name, o.color); }
      if (R) this.drawPin(R.x, R.y, this.rivalColor, 1);
      if (G) this.drawPin(G.x, G.y, this.pinColor, 1);
      if (rt > 0.6 || (!pr.guess && !others.length)) this.drawFlag(A.x, A.y, pr.label, Math.min(1, (rt - 0.6) / 0.4 || 1));
    }
    if (this.pin && !this.pairs.length) {
      const p = project(this.pin);
      const P = this.toScreen(p.x, p.y);
      const t = Math.min(1, (now - this.dropT) / 280);
      // a ripple where it lands
      const rp = Math.min(1, (now - this.dropT) / 600);
      if (rp < 1) {
        ctx.save();
        ctx.globalAlpha = (1 - rp) * 0.6;
        ctx.strokeStyle = this.pinColor; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.ellipse(P.x, P.y, 6 + rp * 22, (6 + rp * 22) * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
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
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(x, y, 6, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.translate(x, y);
    ctx.shadowColor = 'rgba(0,0,0,0.25)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-3, -9, -11, -13, -11, -22);
    ctx.arc(0, -22, 11, Math.PI, 0);
    ctx.bezierCurveTo(11, -13, 3, -9, 0, 0);
    ctx.fillStyle = col; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -22, 4.2, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
  }

  private drawTag(x: number, y: number, text: string, col: string) {
    const { ctx } = this;
    ctx.save();
    ctx.font = '700 12px Barlow, system-ui, sans-serif';
    const w = ctx.measureText(text).width + 12;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.roundRect(x - w / 2, y - 18, w, 18, 9); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - 8.5);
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
