import { LITE } from '../lite/lite';
import type { CityMap } from '../world/map';

/**
 * The HUD: a rotating radar (roads pre-drawn once, blips on top), money / clock / heat badges
 * top right, health and armour under the radar, the weapon, a speedometer in cars, objective
 * and dialogue panels, prompts, a crosshair and full-screen banners.
 */

export interface Blip {
  x: number;
  z: number;
  kind: 'mission' | 'police' | 'target' | 'car' | 'dest' | 'shop' | 'race' | 'boat' | 'way' | 'jet' | 'bandit' | 'garage' | 'crowd' | 'bank' | 'home' | 'guns' | 'biz' | 'casino';
  label?: string;
}

const CSS = `
#hud { position: fixed; inset: 0; pointer-events: none; z-index: 10; color: #fff; font-family: 'Barlow', system-ui, sans-serif; }
#hud .tr { position: absolute; top: 22px; right: 28px; text-align: right; }
#hud .money { font: 800 34px/1 'Barlow Condensed', 'Barlow', sans-serif; letter-spacing: .02em; color: #9dffb0; text-shadow: 0 2px 0 #0b3a1d, 0 0 14px rgba(0,0,0,.45); }
#hud .clock { margin-top: 6px; font: 700 18px/1 'Barlow Condensed', sans-serif; color: #fff; opacity: .9; text-shadow: 0 2px 6px rgba(0,0,0,.6); }
#hud .heat { margin-top: 10px; display: flex; gap: 6px; justify-content: flex-end; }
#hud .heat i { width: 22px; height: 22px; border-radius: 50%; display: block; background: rgba(255,255,255,.12); border: 2px solid rgba(255,255,255,.25); }
#hud .heat i.on { background: radial-gradient(circle at 40% 35%, #fff 0 18%, #ffd166 30%, #ff9f1c 100%); border-color: #fff4d6; box-shadow: 0 0 10px #ffb347; }
#hud .heat.flash i.on { animation: hb .5s steps(2) infinite; }
@keyframes hb { 50% { background: radial-gradient(circle at 40% 35%, #fff 0 18%, #7cc6ff 30%, #2b6fff 100%); box-shadow: 0 0 10px #4da3ff; } }
#hud .weapon { margin-top: 12px; font: 700 16px/1 'Barlow Condensed', sans-serif; opacity: .9; text-shadow: 0 2px 6px rgba(0,0,0,.6); }
#hud .radarwrap { position: absolute; left: 28px; bottom: 28px; width: 220px; }
#hud canvas.radar { width: 220px; height: 220px; border-radius: 50%; border: 3px solid rgba(255,255,255,.85); box-shadow: 0 6px 24px rgba(0,0,0,.45); background: #2a3a40; }
#hud .bars { display: flex; gap: 6px; margin-top: 10px; }
#hud .bar { flex: 1; height: 9px; border-radius: 5px; background: rgba(0,0,0,.45); overflow: hidden; border: 1px solid rgba(255,255,255,.25); }
#hud .bar b { display: block; height: 100%; width: 100%; }
#hud .hp b { background: linear-gradient(90deg, #4cd964, #8ef08f); }
#hud .ar b { background: linear-gradient(90deg, #4da3ff, #9fd0ff); }
#hud .speed { position: absolute; right: 30px; bottom: 26px; text-align: right; text-shadow: 0 2px 8px rgba(0,0,0,.6); }
#hud .speed .v { font: 800 64px/0.9 'Barlow Condensed', sans-serif; }
#hud .speed .u { font: 700 14px/1 'Barlow', sans-serif; letter-spacing: .3em; opacity: .8; }
#hud .speed .n { font: 600 14px/1 'Barlow', sans-serif; opacity: .8; margin-top: 4px; }
#hud .obj { position: absolute; left: 50%; bottom: 120px; transform: translateX(-50%); max-width: 70vw; text-align: center; font: 600 20px/1.35 'Barlow', sans-serif; text-shadow: 0 2px 10px rgba(0,0,0,.8); }
#hud .obj em { font-style: normal; color: #ffd166; }
#hud .dlg { position: absolute; left: 50%; bottom: 168px; transform: translateX(-50%); max-width: 64vw; padding: 10px 16px; border-radius: 10px; background: rgba(10,14,20,.55); backdrop-filter: blur(3px); font: 500 19px/1.4 'Barlow', sans-serif; opacity: 0; transition: opacity .3s; }
#hud .dlg b { color: #ff8fa3; font-weight: 800; margin-right: 6px; }
#hud .dlg.on { opacity: 1; }
#hud .prompt { position: absolute; left: 50%; top: 62%; transform: translateX(-50%); padding: 7px 14px; border-radius: 8px; background: rgba(10,14,20,.6); font: 600 16px/1 'Barlow', sans-serif; opacity: 0; transition: opacity .2s; }
#hud .prompt.on { opacity: 1; }
#hud .prompt kbd { display: inline-block; min-width: 18px; padding: 2px 6px; margin-right: 6px; border-radius: 4px; background: #fff; color: #111; font: 800 13px/1.2 'Barlow', sans-serif; text-align: center; }
#hud .xh { position: absolute; left: 50%; top: 50%; width: 22px; height: 22px; margin: -11px 0 0 -11px; opacity: 0; transition: opacity .15s; }
#hud .xh.on { opacity: 1; }
#hud .xh i { position: absolute; left: 10px; top: 10px; width: 2px; height: 2px; background: #fff; box-shadow: 0 0 3px #000; }
#hud .xh i:nth-child(2), #hud .xh i:nth-child(3) { width: 7px; }
#hud .xh i:nth-child(4), #hud .xh i:nth-child(5) { height: 7px; }
#hud .xh i:nth-child(2) { transform: translateX(calc(-5px - var(--gap, 4px))); }
#hud .xh i:nth-child(3) { transform: translateX(var(--gap, 4px)); }
#hud .xh i:nth-child(4) { transform: translateY(calc(-5px - var(--gap, 4px))); }
#hud .xh i:nth-child(5) { transform: translateY(var(--gap, 4px)); }
#hud .xh.hit i { background: #ff4d4d; }
#hud .banner { position: absolute; left: 0; right: 0; top: 34%; text-align: center; opacity: 0; transition: opacity .5s; }
#hud .banner.on { opacity: 1; }
#hud .banner.slim { top: 7%; } #hud .banner.slim .big { font-size: 30px; text-shadow: 0 2px 8px rgba(0,0,0,.7); } #hud .banner.slim .sub { margin-top: 6px; font-size: 15px; letter-spacing: .06em; text-transform: none; }
#hud .banner .big { font: 900 clamp(48px, 8vw, 110px)/1 'Bungee', 'Barlow', sans-serif; letter-spacing: .03em; text-shadow: 0 6px 0 rgba(0,0,0,.45), 0 0 40px rgba(0,0,0,.5); }
#hud .banner .sub { margin-top: 10px; font: 700 22px/1 'Barlow', sans-serif; letter-spacing: .25em; text-transform: uppercase; text-shadow: 0 2px 8px rgba(0,0,0,.7); }
#hud .toast { position: absolute; left: 28px; top: 22px; max-width: 380px; padding: 12px 16px; border-radius: 10px; background: rgba(10,14,20,.6); backdrop-filter: blur(3px); font: 500 16px/1.4 'Barlow', sans-serif; opacity: 0; transform: translateY(-8px); transition: all .3s; }
#hud .toast.on { opacity: 1; transform: none; }
#hud .area { position: absolute; right: 30px; bottom: 130px; text-align: right; font: 800 26px/1 'Barlow Condensed', sans-serif; letter-spacing: .06em; text-shadow: 0 2px 10px rgba(0,0,0,.7); opacity: 0; transition: opacity .6s; }
#hud .area.on { opacity: 1; }
#hud .area small { display: block; font: 600 13px/1.4 'Barlow', sans-serif; letter-spacing: .2em; opacity: .8; text-transform: uppercase; }
#hud .timer { position: absolute; top: 22px; left: 50%; transform: translateX(-50%); font: 800 34px/1 'Barlow Condensed', sans-serif; text-shadow: 0 2px 8px rgba(0,0,0,.7); }
#hud .dmg { position: absolute; inset: 0; box-shadow: inset 0 0 160px rgba(200,0,0,0); transition: box-shadow .25s; }
#hud .help { position: absolute; right: 28px; top: 118px; width: 320px; padding: 18px 20px 14px; border-radius: 12px; background: rgba(14,17,24,.8); font: 500 15px/1.3 'Barlow', sans-serif; display: none; }
#hud .help.on { display: block; }
#hud .help h4 { margin: 0 0 8px; font: 800 20px/1 'Barlow', sans-serif; }
#hud .help section + section { margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,.16); }
#hud .help div { display: flex; justify-content: space-between; flex-direction: row-reverse; padding: 2px 0; }
#hud .help p { margin: 10px 0 0; color: rgba(255,255,255,.7); font-size: 14px; }
#hud .help kbd { display: inline-block; padding: 2px 7px; margin-left: 3px; border-radius: 4px; background: rgba(255,255,255,.9); color: #14181f; font: 800 12px/1.3 'Barlow', sans-serif; }
`;

export class Hud {
  readonly root: HTMLElement;
  private radar: HTMLCanvasElement;
  private rctx: CanvasRenderingContext2D;
  readonly roadsImg: HTMLCanvasElement;
  readonly mapScale = 0.5;
  private scale = 0.5; // px per metre in the road image
  private els: Record<string, HTMLElement> = {};
  private dlgT = 0;
  private toastT = 0;
  private areaT = 0;
  private lastArea = '';
  private bannerT = 0;
  /** 0..1: pull the radar out (driving fast) */
  zoomOut = 0;
  private zoomNow = 1.6;

  constructor(private map: CityMap) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root = document.getElementById('hud')!;
    this.root.innerHTML = `
      <div class="dmg"></div>
      <div class="tr"><div class="money">$0</div><div class="clock"></div><div class="heat">${'<i></i>'.repeat(5)}</div><div class="weapon"></div></div>
      <div class="radarwrap"><canvas class="radar" width="440" height="440"></canvas><div class="bars"><div class="bar hp"><b></b></div><div class="bar ar"><b></b></div></div></div>
      <div class="speed" style="display:none"><div class="v">0</div><div class="u">MPH</div><div class="n"></div></div>
      <div class="dlg"></div>
      <div class="obj"></div>
      <div class="prompt"></div>
      <div class="xh"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="banner"><div class="big"></div><div class="sub"></div></div>
      <div class="toast"></div>
      <div class="area"></div>
      <div class="timer" style="display:none"></div>
      <div class="help"></div>`;
    for (const k of ['money', 'clock', 'heat', 'weapon', 'speed', 'dlg', 'obj', 'prompt', 'xh', 'banner', 'toast', 'area', 'timer', 'dmg', 'help']) this.els[k] = this.root.querySelector('.' + k)!;
    this.radar = this.root.querySelector('canvas.radar')!;
    if (LITE) this.radar.width = this.radar.height = 220;
    this.rctx = this.radar.getContext('2d')!;
    this.roadsImg = this.drawRoads();
  }

  private drawRoads(): HTMLCanvasElement {
    const b = this.map.bounds;
    const s = this.scale;
    const c = document.createElement('canvas');
    c.width = Math.ceil((b.x1 - b.x0) * s);
    c.height = Math.ceil((b.z1 - b.z0) * s);
    const g = c.getContext('2d')!;
    g.fillStyle = '#1f5f73';
    g.fillRect(0, 0, c.width, c.height);
    const X = (x: number) => (x - b.x0) * s, Z = (z: number) => (z - b.z0) * s;
    for (const r of this.map.rects) {
      g.fillStyle = r.kind === 'sand' ? '#e9d8a6' : r.kind === 'park' || r.kind === 'green' ? '#7fb069' : r.kind === 'swamp' ? '#5d7a4a' : r.kind === 'dock' ? '#9b7e5b' : r.kind === 'pond' ? '#2b6f7a' : r.kind === 'apron' ? '#a9aaa6' : '#c9c2b2';
      g.fillRect(X(r.x0), Z(r.z0), (r.x1 - r.x0) * s, (r.z1 - r.z0) * s);
    }
    for (const q of this.map.shores) {
      g.fillStyle = '#7fb069';
      g.beginPath();
      for (const [x, z] of q.pts) g.lineTo(X(x), Z(z));
      g.fill();
    }
    for (const p of this.map.plazas) {
      g.fillStyle = '#e0c9a8';
      g.beginPath();
      g.arc(X(p.x), Z(p.z), p.r * s, 0, 7);
      g.fill();
    }
    for (const l of this.map.lots) {
      g.fillStyle = l.zone === 'downtown' ? '#9a948a' : '#b3aa98';
      g.fillRect(X(l.x - l.hw), Z(l.z - l.hd), l.hw * 2 * s, l.hd * 2 * s);
    }
    g.lineCap = 'square';
    for (const rd of this.map.roads) {
      g.strokeStyle = '#f4f1ea';
      g.lineWidth = Math.max(3, rd.width * s * 0.9);
      g.beginPath();
      g.moveTo(X(rd.x0), Z(rd.z0));
      g.lineTo(X(rd.x1), Z(rd.z1));
      g.stroke();
    }
    return c;
  }

  /** (a page element is only touched when what it shows has changed: each touch has the browser lay out and paint) */
  private shown: Record<string, unknown> = {};
  private same(k: string, v: unknown): boolean {
    if (this.shown[k] === v) return true;
    this.shown[k] = v;
    return false;
  }

  set money(v: number) {
    if (this.same('money', Math.floor(v))) return;
    this.els.money.textContent = '$' + Math.floor(v).toLocaleString('en-US');
  }
  set clock(s: string) {
    if (this.same('clock', s)) return;
    this.els.clock.textContent = s;
  }
  heat(level: number, flashing: boolean) {
    if (this.same('heat', level * 2 + (flashing ? 1 : 0))) return;
    const is = this.els.heat.querySelectorAll('i');
    is.forEach((el, i) => el.classList.toggle('on', i < level));
    this.els.heat.classList.toggle('flash', flashing && level > 0);
    this.els.heat.style.display = level > 0 ? 'flex' : 'none';
  }
  set weapon(s: string) {
    if (this.same('weapon', s)) return;
    this.els.weapon.textContent = s;
  }
  bars(hp: number, armour: number) {
    if (this.same('bars', `${hp.toFixed(1)} ${armour.toFixed(1)}`)) return;
    (this.els.root ?? this.root).querySelector<HTMLElement>('.hp b')!.style.width = `${Math.max(0, Math.min(100, hp))}%`;
    this.root.querySelector<HTMLElement>('.ar b')!.style.width = `${Math.max(0, Math.min(100, armour))}%`;
    (this.root.querySelector('.ar') as HTMLElement).style.display = armour > 0 ? 'block' : 'none';
  }
  speed(mph: number | null, name = '') {
    const el = this.els.speed;
    if (this.same('speed', mph === null ? null : Math.round(mph) + name)) return;
    if (mph === null) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    (el.querySelector('.v') as HTMLElement).textContent = String(Math.round(mph));
    (el.querySelector('.n') as HTMLElement).textContent = name;
  }
  objective(html: string) {
    this.els.obj.innerHTML = html;
  }
  say(who: string, text: string, secs = 5) {
    this.els.dlg.innerHTML = `<b>${who}</b>${text}`;
    this.els.dlg.classList.add('on');
    this.dlgT = secs;
  }
  prompt(html: string | null) {
    if (this.same('prompt', html)) return;
    if (html) this.els.prompt.innerHTML = html;
    this.els.prompt.classList.toggle('on', !!html);
  }
  /** `gap`: how wide the shots are going, in pixels */
  crosshair(on: boolean, hit = false, gap = 4) {
    if (on && !this.same('xg', Math.round(gap))) this.els.xh.style.setProperty('--gap', `${Math.round(gap)}px`);
    if (this.same('xh', (on ? 1 : 0) + (hit ? 2 : 0))) return;
    this.els.xh.classList.toggle('on', on);
    this.els.xh.classList.toggle('hit', hit);
  }
  /** `slim`: a line near the top, for when the middle of the screen is what you are looking at */
  banner(big: string, sub: string, color: string, secs = 3.5, slim = false) {
    const b = this.els.banner;
    b.classList.toggle('slim', slim);
    (b.querySelector('.big') as HTMLElement).textContent = big;
    (b.querySelector('.big') as HTMLElement).style.color = color;
    (b.querySelector('.sub') as HTMLElement).textContent = sub;
    b.classList.add('on');
    this.bannerT = secs;
  }
  toast(html: string, secs = 5) {
    this.els.toast.innerHTML = html;
    this.els.toast.classList.add('on');
    this.toastT = secs;
  }
  area(name: string, sub: string) {
    if (name === this.lastArea) return;
    this.lastArea = name;
    this.els.area.innerHTML = `${name}<small>${sub}</small>`;
    this.els.area.classList.add('on');
    this.areaT = 4;
  }
  timer(secs: number | null) {
    const el = this.els.timer;
    if (secs === null) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    const m = Math.floor(secs / 60), s = Math.floor(secs % 60);
    el.textContent = `${m}:${String(s).padStart(2, '0')}`;
    el.style.color = secs < 20 ? '#ff6b6b' : '#fff';
  }
  hurt(k: number) {
    if (this.same('hurt', k.toFixed(2))) return;
    this.els.dmg.style.display = k > 0.004 ? 'block' : 'none';
    this.els.dmg.style.boxShadow = `inset 0 0 160px rgba(200,0,0,${Math.min(0.75, k)})`;
  }
  help(html: string) {
    this.els.help.innerHTML = html;
  }
  set helpOn(v: boolean) {
    if (this.same('help', v)) return;
    this.els.help.classList.toggle('on', v);
  }

  private frame = 0;
  /** the police search circle on the radar (null when nobody's looking) */
  search: { x: number; z: number; r: number } | null = null;

  update(dt: number, px: number, pz: number, camYaw: number, heading: number, blips: Blip[], waypoint: { x: number; z: number } | null, route: { x: number; z: number }[] | null = null) {
    if (this.dlgT > 0 && (this.dlgT -= dt) <= 0) this.els.dlg.classList.remove('on');
    if (this.toastT > 0 && (this.toastT -= dt) <= 0) this.els.toast.classList.remove('on');
    if (this.areaT > 0 && (this.areaT -= dt) <= 0) this.els.area.classList.remove('on');
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.els.banner.classList.remove('on');
    // (the light renderer: the radar is a picture of its own to paint, so every fourth frame)
    if (LITE && ++this.frame % 4) return;
    // radar: north-up rotated by the camera
    const g = this.rctx;
    const W = 440, R = W / 2;
    g.setTransform(this.radar.width / W, 0, 0, this.radar.width / W, 0, 0);
    // canvas px per metre on the radar (~140 m radius on foot, zooming out with speed)
    this.zoomNow += (1.6 - 0.75 * this.zoomOut - this.zoomNow) * Math.min(1, dt * 2);
    const zoom = this.zoomNow;
    const b = this.map.bounds;
    g.save();
    g.clearRect(0, 0, W, W);
    g.beginPath();
    g.arc(R, R, R, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#1f5f73';
    g.fillRect(0, 0, W, W);
    g.translate(R, R);
    // camera yaw 0 looks along -z (north): rotate so the view direction is up
    g.rotate(camYaw);
    g.scale(zoom / this.scale, zoom / this.scale);
    g.drawImage(this.roadsImg, -(px - b.x0) * this.scale, -(pz - b.z0) * this.scale);
    g.restore();
    g.save();
    g.translate(R, R);
    g.rotate(camYaw);
    const toR = (x: number, z: number) => [(x - px) * zoom, (z - pz) * zoom] as const;
    // the police search area (they last saw you in there): get out of it and stay out of sight
    if (this.search) {
      const [sx, sz] = toR(this.search.x, this.search.z);
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
      g.fillStyle = `rgba(255,60,70,${0.12 + pulse * 0.08})`;
      g.strokeStyle = `rgba(120,170,255,${0.55 + pulse * 0.3})`;
      g.lineWidth = 4;
      g.beginPath();
      g.arc(sx, sz, this.search.r * zoom, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    // the GPS route along the roads (or a straight line to the waypoint)
    if (route && route.length > 1) {
      g.strokeStyle = 'rgba(190,120,255,.95)';
      g.lineWidth = 7;
      g.lineJoin = 'round';
      g.beginPath();
      g.moveTo(0, 0);
      for (const p of route) {
        const [x, z] = toR(p.x, p.z);
        g.lineTo(x, z);
      }
      g.stroke();
    } else if (waypoint) {
      const [wx, wz] = toR(waypoint.x, waypoint.z);
      g.strokeStyle = 'rgba(255,209,102,.9)';
      g.lineWidth = 5;
      g.setLineDash([10, 8]);
      g.beginPath();
      g.moveTo(0, 0);
      const l = Math.hypot(wx, wz), m = Math.min(l, R - 14);
      g.lineTo((wx / (l || 1)) * m, (wz / (l || 1)) * m);
      g.stroke();
      g.setLineDash([]);
    }
    for (const bl of blips) {
      let [x, z] = toR(bl.x, bl.z);
      const l = Math.hypot(x, z);
      const edge = l > R - 14;
      if (edge) {
        x = (x / l) * (R - 14);
        z = (z / l) * (R - 14);
      }
      g.save();
      g.translate(x, z);
      g.rotate(-camYaw);
      const col = bl.kind === 'police' ? '#ff4d4d' : bl.kind === 'mission' ? '#ff8fa3' : bl.kind === 'race' ? '#7cf' : bl.kind === 'dest' || bl.kind === 'target' ? '#ffd166' : bl.kind === 'shop' ? '#9dffb0' : bl.kind === 'boat' ? '#5ee0ff' : bl.kind === 'way' ? '#c78bff' : bl.kind === 'jet' || bl.kind === 'home' ? '#7dffb0' : bl.kind === 'biz' ? '#ffc94d' : bl.kind === 'casino' ? '#ff4f8b' : bl.kind === 'bank' ? '#4fd07a' : bl.kind === 'guns' ? '#ff9a3c' : bl.kind === 'bandit' ? '#ff4d4d' : bl.kind === 'garage' ? '#ffb02e' : bl.kind === 'crowd' ? '#ff5dd0' : '#fff';
      g.fillStyle = col;
      g.strokeStyle = '#111';
      g.lineWidth = 3;
      g.beginPath();
      if (bl.kind === 'police') g.arc(0, 0, 8, 0, Math.PI * 2);
      else if (bl.kind === 'crowd') g.arc(0, 0, 13, 0, Math.PI * 2);
      else if (bl.kind === 'jet' || bl.kind === 'bandit') {
        // a little plane
        g.moveTo(0, -13);
        g.lineTo(3, -4);
        g.lineTo(13, 3);
        g.lineTo(3, 2);
        g.lineTo(3, 9);
        g.lineTo(7, 13);
        g.lineTo(-7, 13);
        g.lineTo(-3, 9);
        g.lineTo(-3, 2);
        g.lineTo(-13, 3);
        g.lineTo(-3, -4);
        g.closePath();
      }
      else if (bl.kind === 'mission') {
        g.moveTo(0, -13);
        g.lineTo(11, 8);
        g.lineTo(-11, 8);
        g.closePath();
      } else if (bl.kind === 'home') {
        g.moveTo(0, -12);
        g.lineTo(12, -1);
        g.lineTo(8, -1);
        g.lineTo(8, 10);
        g.lineTo(-8, 10);
        g.lineTo(-8, -1);
        g.lineTo(-12, -1);
        g.closePath();
      } else if (bl.kind === 'guns') {
        // a little pistol
        for (const [px, py] of [[-12, -8], [12, -8], [12, -1], [1, -1], [-2, 10], [-10, 10], [-7, -1], [-12, -1]]) g.lineTo(px, py);
        g.closePath();
      } else if (bl.kind === 'casino') {
        // a playing card
        g.roundRect(-8, -11, 16, 22, 3);
      } else if (bl.kind === 'biz') {
        // a gold diamond
        g.moveTo(0, -12);
        g.lineTo(11, 0);
        g.lineTo(0, 12);
        g.lineTo(-11, 0);
        g.closePath();
      } else if (bl.kind === 'bank') g.arc(0, 0, 11, 0, Math.PI * 2);
      else g.rect(-9, -9, 18, 18);
      g.fill();
      g.stroke();
      if (bl.kind === 'bank') {
        g.fillStyle = '#0b2a17';
        g.font = '800 17px Barlow, sans-serif';
        g.textAlign = 'center';
        g.fillText('$', 0, 6);
      }
      if (bl.label && !edge) {
        g.fillStyle = '#111';
        g.font = '800 14px Barlow, sans-serif';
        g.textAlign = 'center';
        g.fillText(bl.label, 0, 5);
      }
      g.restore();
    }
    g.restore();
    // the player arrow (always at the centre)
    g.save();
    g.translate(R, R);
    g.rotate(camYaw - heading + Math.PI);
    g.fillStyle = '#fff';
    g.strokeStyle = '#111';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, -16);
    g.lineTo(11, 12);
    g.lineTo(0, 6);
    g.lineTo(-11, 12);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
    // N marker
    g.save();
    g.translate(R, R);
    g.rotate(camYaw);
    g.fillStyle = '#fff';
    g.font = '800 22px Barlow, sans-serif';
    g.textAlign = 'center';
    g.fillText('N', 0, -R + 26);
    g.restore();
  }
}
