import type { Quality } from '../ctx';
/** Before anything is fetched: can this browser draw the city at all, and how well? A quality the player chose himself always wins ('biscayne.chose', set by the settings screen) */
const get = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, put = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* forbidden: guessed again next time */ } };
const LADDER: Quality[] = ['low', 'medium', 'high', 'ultra'], is = (v: string): v is Quality => (LADDER as string[]).includes(v);
/** a first guess from the name of the graphics chip */
export function guess(info: { vendor?: string; architecture?: string; description?: string }, ua: string, cores: number): Quality {
  const v = (info.vendor ?? '').toLowerCase(), a = ((info.architecture ?? '') + ' ' + (info.description ?? '')).toLowerCase(); if (/CrOS|Android|iPhone|iPad/.test(ua) || cores <= 4) return 'low';
  if (v === 'apple' || v === 'nvidia') return 'high'; if (v === 'amd') return /rdna|navi/.test(a) ? 'high' : 'medium'; if (v === 'intel') return /xe-?2|hpg|arc/.test(a) ? 'medium' : 'low'; return /apple/.test(a) ? 'high' : 'low';
}
/** null = it cannot be drawn here, and the page says so */
export async function gate(q: URLSearchParams): Promise<Quality | null> {
  const asked = q.get('q') ?? '', gpu = (navigator as any).gpu, a = q.has('webgl') ? {} : await gpu?.requestAdapter({ powerPreference: 'high-performance' }).catch(() => null);
  if (!a || (a as any).info?.isFallbackAdapter) { sorry(gpu ? 'This browser could not reach a graphics chip that can draw the city. Closing other tabs, or turning on graphics acceleration in the browser’s settings, often helps.' : 'Biscayne is drawn with WebGPU, which this browser does not have. Use a computer with an up-to-date Chrome or Edge.'); return null; }
  /** the least the city's materials need (measured: with fewer, streets and sky stay black); almost every chip has 48 and 28 */ const l = (a as any).limits, few = (l?.maxSampledTexturesPerShaderStage ?? 48) < 48;
  if (l && (l.maxSampledTexturesPerShaderStage < 24 || l.maxInterStageShaderVariables < 20)) { sorry('The graphics chip or browser on this device is too limited to draw the city. Try a newer computer with an up-to-date Chrome or Edge.'); return null; }
  if (is(asked)) return asked; const kept = (() => { try { return JSON.parse(get('biscayne.v1') || '{}').settings?.quality ?? ''; } catch { return ''; } })(); if (get('biscayne.chose') && is(kept)) return kept;
  const was = get('biscayne.auto'); if (is(was)) return was; const g = few ? 'low' : guess((a as any).info ?? {}, navigator.userAgent, navigator.hardwareConcurrency ?? 8); put('biscayne.auto', g); return g;
}
/** the player's own choice */ export const chose = () => put('biscayne.chose', '1');
/** Watches the title: a machine that cannot keep up gets the next lower quality, once per step, before anybody drives. `full` = the picture inside is already as small as it goes; when it is not (the processor is what is slow) it waits twice as long */
export function watch(now: Quality, q: URLSearchParams, fps: () => number, full: () => boolean, title: () => boolean) {
  if (q.has('q') || get('biscayne.chose') || now === 'low') return; let slow = 0, n = 0; const id = setInterval(() => { const f = fps(); if (f < 0 && title()) return; /* (nothing can be said yet: it counts neither for nor against. It used to eat up the forty seconds of exactly the slow machines) */ if (++n > 40 || !title()) { clearInterval(id); return; } if (document.hidden) { slow = 0; return; } slow = f < 27 ? slow + 1 : 0; if (slow >= (full() ? 7 : 14)) { clearInterval(id); put('biscayne.auto', LADDER[LADDER.indexOf(now) - 1]); location.reload(); } }, 1000);
}
function sorry(why: string) {
  const d = document.createElement('div'); d.setAttribute('role', 'alert'); d.style.cssText = 'position:fixed;inset:0;display:grid;align-content:center;padding:0 7vw;background:#2c2a40;color:#fff;pointer-events:auto;font:500 19px/1.5 Lexend,system-ui,sans-serif';
  const h = document.createElement('h1'), p = document.createElement('p'), l = document.createElement('a'); h.textContent = 'Biscayne can’t start here'; h.style.cssText = 'margin:0 0 14px;font:800 clamp(38px,6vw,76px)/.95 "Big Shoulders Display","Arial Narrow",Impact,sans-serif'; p.textContent = why; p.style.cssText = 'margin:0 0 26px;max-width:52ch'; l.textContent = 'All games'; l.href = 'play.html'; l.style.cssText = 'justify-self:start;padding:12px 20px;background:#fff;color:#17131c;font-weight:700;text-decoration:none'; d.append(h, p, l); document.body.append(d);
}
