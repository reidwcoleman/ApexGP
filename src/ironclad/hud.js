import * as THREE from 'three';
import { SPEAKERS } from './levels.js';

const $ = (s) => document.querySelector(s);
const BASE = import.meta.env.BASE_URL;
let VOICE = {};
fetch(`${BASE}ironclad/voice/index.json`).then((r) => r.json()).then((j) => (VOICE = j)).catch(() => {});
// djb2 of "who|text" (same as blender/ironclad/voice.py)
export function voiceKey(who, text) {
  let h = 5381;
  for (const ch of `${who}|${text}`) h = (Math.imul(h, 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(16).padStart(8, '0');
}

export class HUD {
  constructor() {
    this.el = $('#hud');
    this.armor = $('#vitals .armor .fill'); this.health = $('#vitals .health .fill'); this.fuel = $('#vitals .fuel .fill');
    this.heat = $('#kit .heat'); this.heatF = $('#kit .heat .fill');
    this.abR = $('#ab-rockets'); this.abP = $('#ab-pulse'); this.abC = $('#ab-charge'); this.abW = $('#ab-whip'); this.abS = $('#ab-strafe'); this.feedEl = $('#feed');
    this.obj = $('.obj-text'); this.chap = $('.obj-chapter');
    this.subs = $('#subs'); this.promptEl = $('#prompt'); this.toastEl = $('#toast');
    this.hm = $('#hitmark'); this.cross = $('#crosshair'); this.dmgdir = $('#dmgdir'); this.vig = $('#vignette-dmg');
    this.boss = $('#boss'); this.bossFill = $('#boss .fill'); this.bossShield = $('#boss .shield'); this.bossState = $('#boss .boss-state');
    this.queue = []; this.subT = 0; this.kickV = 0;
  }
  show(on) { this.el.classList.toggle('hidden', !on); }
  update(dt, g) {
    const P = g.player;
    if (!P) return;
    this.armor.style.transform = `scaleX(${P.armor / 100})`;
    this.health.style.transform = `scaleX(${P.hp / 100})`;
    this.fuel.style.transform = `scaleX(${P.fuel / 100})`;
    this.heatF.style.transform = `scaleX(${P.heat / 100})`;
    this.heat.classList.toggle('over', P.over);
    for (const [el, k] of [[this.abR, 'rockets'], [this.abP, 'pulse'], [this.abC, 'charge'], [this.abW, 'whip'], [this.abS, 'strafe']]) {
      if (!el || P.CD[k] === undefined) continue;
      const p = 1 - P.cd[k] / P.CD[k];
      el.style.setProperty('--p', p.toFixed(3));
      el.classList.toggle('ready', P.cd[k] <= 0);
    }
    this.vig.style.opacity = Math.max(0, (1 - P.hp / 100) * 0.9 - 0.1).toFixed(2);
    this.cross.classList.toggle('enemy', !!P.aimTarget);
    this.kickV = Math.max(0, this.kickV - dt * 30);
    const s = 1 + this.kickV * 0.08 + Math.min(1, Math.hypot(P.vel.x, P.vel.z) / 9) * 0.4 * (1 - P.zoom);
    for (const [i, c] of [...this.cross.children].slice(0, 4).entries()) {
      const d = [[0, -1], [0, 1], [-1, 0], [1, 0]][i];
      c.style.transform = `translate(${d[0] * (s - 1) * 14}px, ${d[1] * (s - 1) * 14}px)`;
    }
    // subtitles
    if (this.subT > 0) {
      this.subT -= dt;
      if (this.subT <= 0) this.nextSub();
    }
    if (g.boss && g.boss.active) {
      this.boss.classList.remove('hidden');
      this.bossFill.style.transform = `scaleX(${Math.max(0, g.boss.hp / g.boss.maxHp)})`;
      this.bossShield.style.opacity = g.boss.shield ? 1 : 0;
      this.bossState.textContent = !g.boss.alive ? '' : g.boss.shield ? 'SHIELDED — use Pip\'s pulse up close' : `SHIELD DOWN — open fire! ${Math.ceil(g.boss.stunT)}`;
    } else this.boss.classList.add('hidden');
  }
  kick() { this.kickV = 1; }
  hit(kill, head, shielded) {
    this.hm.classList.remove('on', 'kill');
    void this.hm.offsetWidth;
    this.hm.classList.add('on');
    if (kill) this.hm.classList.add('kill');
    this.hm.style.filter = shielded ? 'hue-rotate(160deg)' : '';
  }
  damageFrom(p, P) {
    if (!p) return;
    const cam = P.camYaw;
    const a = Math.atan2(p.x - P.pos.x, p.z - P.pos.z) - cam;
    const d = document.createElement('div');
    d.style.transform = `rotate(${-a}rad)`;
    this.dmgdir.appendChild(d);
    setTimeout(() => d.remove(), 1100);
  }
  chapter(t) { this.chap.textContent = t; }
  objective(t, flash) {
    this.obj.innerHTML = t;
    this.obj.parentElement.style.opacity = t ? 1 : 0;
    if (flash) { this.obj.classList.remove('flash'); void this.obj.offsetWidth; this.obj.classList.add('flash'); }
  }
  // lines: [[speaker, text], ...]; returns promise resolved when all shown
  say(lines, onLine) {
    return new Promise((res) => {
      for (const [i, l] of lines.entries()) this.queue.push({ l, res: i === lines.length - 1 ? res : null, onLine });
      if (this.subT <= 0) this.nextSub();
    });
  }
  nextSub() {
    const q = this.queue.shift();
    if (!q) { this.subs.innerHTML = ''; return; }
    const [who, text] = q.l;
    this.subs.innerHTML = `<span class="line"><span class="who ${who}">${SPEAKERS[who] ?? who}</span>${text}</span>`;
    this.subT = Math.max(2.2, 0.9 + text.length * 0.055);
    const k = voiceKey(who, text);
    if (VOICE[k]) {
      this.subT = VOICE[k] + 0.45;
      try { this.voice?.pause(); this.voice = new Audio(`${BASE}ironclad/voice/${k}.mp3`); this.voice.volume = 0.95; this.voice.play().catch(() => {}); } catch {}
    }
    q.onLine?.(who, text);
    if (q.res) setTimeout(q.res, this.subT * 1000);
  }
  clearSubs() { this.queue = []; this.subT = 0; this.subs.innerHTML = ''; this.voice?.pause(); }
  prompt(html, sec = 5) {
    this.promptEl.innerHTML = html;
    this.promptEl.classList.add('on');
    clearTimeout(this.pt);
    this.pt = setTimeout(() => this.promptEl.classList.remove('on'), sec * 1000);
  }
  feed(text, cls = '') {
    if (!this.feedEl) return;
    const d = document.createElement('div');
    d.className = 'f ' + cls; d.textContent = text;
    this.feedEl.appendChild(d);
    while (this.feedEl.children.length > 3) this.feedEl.firstChild.remove();
    setTimeout(() => d.remove(), 1500);
  }
  toast(t, sub = '') {
    this.toastEl.innerHTML = `${t}${sub ? `<small>${sub}</small>` : ''}`;
    this.toastEl.classList.remove('on'); void this.toastEl.offsetWidth; this.toastEl.classList.add('on');
  }
}
