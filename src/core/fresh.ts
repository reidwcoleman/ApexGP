/**
 * A tab left open for days keeps running the build it loaded: rounds taken out stay in it, fixes never
 * arrive. Every few minutes (and when the tab comes back into view) this asks the server for the page
 * again; if it now names a different build, the page reloads, but only while `idle()` says nothing is
 * going on (on the menu, not in a party), so nobody is ever pulled out of a game.
 */
export function freshWhenIdle(idle: () => boolean, everyMs = 3 * 60e3) {
  const mine = document.querySelector('script[type="module"][src]')?.getAttribute('src') ?? '';
  // (the dev server's pages name the source, which never changes: nothing to do)
  if (!/\/assets\//.test(mine)) return;
  let busy = false;
  const check = async () => {
    if (busy || document.visibilityState !== 'visible' || !idle()) return;
    busy = true;
    try {
      const html = await (await fetch(location.pathname + '?fresh=' + Date.now(), { cache: 'no-store' })).text();
      const now = /<script type="module"[^>]*\ssrc="([^"]+)"/.exec(html)?.[1];
      if (now && now !== mine && idle()) location.reload();
    } catch {
      /* offline: next time */
    } finally {
      busy = false;
    }
  };
  setInterval(check, everyMs);
  document.addEventListener('visibilitychange', () => void check());
}
