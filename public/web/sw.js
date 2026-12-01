// The service worker of the in-site browser. Every request a browsed page makes lands here (they all live
// under ./~/) and is handed to the open browser page, which fetches it through the relay and rewrites it.
importScripts('v/controller.sw.js');

const PREFIX = new URL('./~/', location.href).pathname;
const SHELL = new URL('./', location.href).href;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// where a ./~/<page>/<tab>/<address> request was going
const target = (u) => {
  try { return decodeURIComponent(u.pathname.slice(PREFIX.length).split('/').slice(2).join('/')); } catch { return ''; }
};

const LOST = (url) => `<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="dark"><title>Reconnecting</title>
<style>html{background:#0d0e12;color:#9a9ca6;font:15px/1.5 system-ui,sans-serif}body{margin:0;min-height:100vh;display:grid;place-items:center}</style>
<p>Reconnecting this tab…</p><script>parent!==self&&parent.postMessage({apexweb:"lost",url:${JSON.stringify(url)}},location.origin)</script>`;

addEventListener('fetch', (e) => {
  if ($scramjetController.shouldRoute(e)) return e.respondWith($scramjetController.route(e));
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || !u.pathname.startsWith(PREFIX)) return;
  // A browsed request nobody claims: the browser stops this worker when idle and it comes back knowing no
  // pages, so give the open page a moment to say hello again before deciding it is gone.
  e.respondWith((async () => {
    for (let i = 0; i < 40; i++) {
      await sleep(100);
      if ($scramjetController.shouldRoute(e)) return $scramjetController.route(e);
    }
    if (e.request.mode !== 'navigate') return new Response('', { status: 504 });
    const url = target(u);
    // opened on its own (a new browser tab, a bookmark): open the browser page on that address instead
    if (e.request.destination === 'document') return Response.redirect(SHELL + (url ? '?go=' + encodeURIComponent(url) : ''), 302);
    return new Response(LOST(url), { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  })());
});
