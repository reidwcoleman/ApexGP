/**
 * Chromebook mode. A Chromebook (ChromeOS: "CrOS" in the user agent, or "Chrome OS" from the client
 * hints) is usually a low-power Intel/MediaTek chip with a small integrated GPU on a high-DPI panel, so
 * every game switches itself to a lean preset there: fewer pixels (the biggest saving on those panels),
 * no shadows or post effects, lighter scenery. Each game applies `chromebook()` to its own settings
 * once, on the first visit from a Chromebook; anything the player changes afterwards is kept.
 *
 * ?chromebook=1 / ?chromebook=0 force it on or off (and remember that, for testing on other machines);
 * the badge's "Turn off" does the same.
 */
const KEY = 'hub.chromebook';

export function onChromeOS(): boolean {
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /\bCrOS\b/.test(navigator.userAgent) || /chrome ?os/i.test(n.userAgentData?.platform ?? '');
}

let cached: boolean | null = null;
/** whether the lean Chromebook preset applies on this machine */
export function chromebook(): boolean {
  if (cached !== null) return cached;
  let forced: string | null = null;
  try {
    const q = new URLSearchParams(location.search).get('chromebook');
    if (q === '1' || q === '0') localStorage.setItem(KEY, q);
    forced = localStorage.getItem(KEY);
  } catch {
    /* no storage */
  }
  cached = forced === '1' ? true : forced === '0' ? false : onChromeOS();
  return cached;
}

/** turn the preset on or off by hand (a game's own settings menu); the page must reload to take it */
export function setChromebook(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* no storage */
  }
  cached = on;
}

/** the pixel ratio a game renders at in Chromebook mode: well under the panel's, never above 1 */
export function chromebookPixelRatio(scale = 0.7): number {
  return Math.min(window.devicePixelRatio || 1, 1) * scale;
}

/**
 * A small note in the corner when a game starts in Chromebook mode, with a way out. Shown once per
 * page load, gone after a few seconds.
 */
export function chromebookBadge(game: string): void {
  if (chromebook()) chromebookNote(game, true);
}

/** the note itself; `off`: with the way out (a game whose full version can't run on these machines has none) */
export function chromebookNote(game: string, off = false): void {
  const show = () => {
    const b = document.createElement('div');
    b.setAttribute('role', 'status');
    b.className = 'cb-note';
    b.style.cssText =
      'position:fixed;left:16px;bottom:16px;z-index:2147483000;display:flex;align-items:center;gap:12px;padding:10px 12px 10px 14px;border-radius:14px;background:rgba(18,17,16,.9);color:#f3efe9;font:500 13px/1.3 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35);transition:opacity .4s,transform .4s;pointer-events:auto';
    b.innerHTML =
      '<span style="width:8px;height:8px;border-radius:50%;background:#3cc57a;flex:none"></span><span><b style="font-weight:700">Chromebook mode</b><br><span style="opacity:.7">' +
      game +
      ' is set up to run smoothly here</span></span>' +
      (!off ? '' : '<button type="button" style="margin-left:4px;padding:6px 10px;border:0;border-radius:8px;background:rgba(255,255,255,.12);color:inherit;font:600 12px system-ui,sans-serif;cursor:pointer">Turn off</button>');
    b.querySelector('button')?.addEventListener('click', () => {
      try {
        localStorage.setItem(KEY, '0');
      } catch {
        /* no storage */
      }
      location.reload();
    });
    document.body.appendChild(b);
    setTimeout(() => {
      b.style.opacity = '0';
      b.style.transform = 'translateY(8px)';
      setTimeout(() => b.remove(), 500);
    }, 7000);
  };
  if (document.body) show();
  else addEventListener('DOMContentLoaded', show, { once: true });
}
