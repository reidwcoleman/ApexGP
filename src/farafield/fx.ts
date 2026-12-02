// Far Afield: confetti. One full-screen canvas that exists only while pieces are falling.
import { chromebook } from '../core/chromebook';
const COLORS = ['#e2553a', '#f4c542', '#2f7fe0', '#3aa76d', '#7b4bd6', '#fbf5e8'];

export function confetti(opts: { x?: number; y?: number; count?: number; spread?: number } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'ff-confetti';
  const dpr = Math.min(devicePixelRatio, chromebook() ? 1 : 2);
  cv.width = innerWidth * dpr; cv.height = innerHeight * dpr;
  document.body.append(cv);
  const ctx = cv.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const ox = opts.x ?? innerWidth / 2, oy = opts.y ?? innerHeight * 0.55;
  const n = opts.count ?? 140, spread = opts.spread ?? 1;
  const ps = Array.from({ length: n }, () => {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2 * spread;
    const v = 520 + Math.random() * 640;
    return { x: ox, y: oy, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, w: 6 + Math.random() * 6, h: 3 + Math.random() * 5, c: COLORS[(Math.random() * COLORS.length) | 0], life: 2.2 + Math.random() };
  });
  let last = performance.now();
  const tick = (now: number) => {
    const dt = Math.min(0.04, (now - last) / 1000);
    last = now;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of ps) {
      p.life -= dt;
      if (p.life <= 0) continue;
      alive++;
      p.vy += 1300 * dt; p.vx *= 1 - 1.6 * dt; p.vy *= 1 - 1.2 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      ctx.save();
      ctx.globalAlpha = Math.min(1, p.life * 2);
      ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.scale(1, Math.abs(Math.cos(p.r * 1.7)) + 0.15);
      ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (alive) requestAnimationFrame(tick); else cv.remove();
  };
  requestAnimationFrame(tick);
}

/** A short shake of an element (a big miss, a lost duel round). */
export function shake(el: HTMLElement) {
  el.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(3px)' }, { transform: 'translateX(0)' }], { duration: 420, easing: 'ease-out' });
}
