// Plays the Blender-rendered story films with timed subtitles; hold Space/Esc to skip.
import { SPEAKERS } from './levels.js';

const BASE = import.meta.env.BASE_URL;

export function playCutscene(name, audio) {
  return new Promise(async (resolve) => {
    const wrap = document.getElementById('cutscene');
    const v = document.getElementById('cut-video');
    const subs = document.getElementById('cut-subs');
    const skip = document.getElementById('cut-skip');
    let cues = [];
    try { cues = await (await fetch(`${BASE}ironclad/cutscenes/${name}.json`)).json(); } catch { cues = []; }
    wrap.classList.remove('hidden');
    subs.innerHTML = '';
    audio?.music(false);
    let done = false, hold = 0, last = performance.now(), cur = -1, raf;
    const finish = () => {
      if (done) return;
      done = true;
      v.muted = false;
      cancelAnimationFrame(raf);
      v.pause();
      removeEventListener('keydown', kd); removeEventListener('keyup', ku);
      wrap.classList.add('hidden');
      subs.innerHTML = '';
      resolve();
    };
    const keys = new Set();
    const kd = (e) => { if (e.code === 'Space' || e.code === 'Escape' || e.code === 'Enter') { keys.add(e.code); e.preventDefault(); } };
    const ku = (e) => keys.delete(e.code);
    addEventListener('keydown', kd); addEventListener('keyup', ku);
    v.src = `${BASE}ironclad/cutscenes/${name}.mp4`;
    v.currentTime = 0;
    let fallbackStart = null;
    v.onended = finish;
    v.onerror = () => { fallbackStart = performance.now(); };
    v.play().catch(() => { fallbackStart = performance.now(); });
    const total = cues.length ? cues[cues.length - 1][1] + 1 : 3;
    // watchdog: if playback never advances (no audio device, blocked autoplay), retry muted
    let lastT = -1, stallT = 0;
    const watch = setInterval(() => {
      if (done) return clearInterval(watch);
      if (!fallbackStart && !v.paused && v.currentTime === lastT) {
        stallT += 0.5;
        if (stallT >= 1.5 && !v.muted) { v.muted = true; v.play().catch(() => {}); }
        if (stallT >= 4) fallbackStart = performance.now() - v.currentTime * 1000;
      } else stallT = 0;
      lastT = v.currentTime;
    }, 500);
    const tick = () => {
      const now = performance.now(), dt = (now - last) / 1000; last = now;
      hold = keys.size ? hold + dt : Math.max(0, hold - dt * 2);
      skip.style.setProperty('--k', Math.min(1, hold / 0.8));
      if (hold > 0.8) return finish();
      const t = fallbackStart ? (now - fallbackStart) / 1000 : v.currentTime;
      if (fallbackStart && t > total) return finish();
      const i = cues.findIndex((c) => t >= c[0] && t < c[1]);
      if (i !== cur) {
        cur = i;
        if (i < 0) subs.innerHTML = '';
        else {
          const [, , who, text] = cues[i];
          if (who === 'title') { const [t1, t2] = text.split('|'); subs.innerHTML = `<div class="title-card"><b>${t1}</b><small>${t2 ?? ''}</small></div>`; }
          else subs.innerHTML = who ? `<span class="line"><span class="who ${who}">${SPEAKERS[who] ?? who}</span>${text}</span>` : `<span class="line caption">${text}</span>`;
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
}
