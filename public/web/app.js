// The in-site browser: tabs, an address bar that searches, a start page. Pages are fetched through the relay
// (../../proxy/server.js) and rewritten in the browser by Scramjet (v/, see v/README.md), so every page a tab
// shows lives in an <iframe> on this origin under ./~/ and is served by sw.js.
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  const svg = (d, extra = '') => `<svg viewBox="0 0 20 20" aria-hidden="true">${extra}<path d="${d}"/></svg>`;
  const ICON = {
    globe: svg('M3 10h14M10 3c2.6 2.7 2.6 11.3 0 14M10 3c-2.6 2.7-2.6 11.3 0 14', '<circle cx="10" cy="10" r="7"/>'),
    search: svg('m13 13 4 4', '<circle cx="9" cy="9" r="5"/>'),
    clock: svg('M10 6.5V10l2.5 1.5', '<circle cx="10" cy="10" r="7"/>'),
    x: svg('m5 5 10 10M15 5 5 15'),
  };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('apexweb.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('apexweb.' + k, JSON.stringify(v)); } catch { /* full or blocked: carry on without saving */ } },
  };

  // ---- where things are ----
  const ROOT = new URL('./', location.href);
  const PREFIX = ROOT.pathname + '~/';
  const qs = new URLSearchParams(location.search);
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // The relay is either at a fixed address (config.js `relay`) or behind a tunnel whose address changes
  // whenever the tunnel restarts; then config.js names a `pointer`, a small file that says where it is now
  // (proxy/home.mjs keeps it up to date). On a dev machine it is the local one unless ?relay= says otherwise
  // (?relay=pointer follows the pointer like the live site does).
  const CFG = window.APEX_WEB || {};
  const POINTER = CFG.pointer && (!LOCAL || qs.get('relay') === 'pointer') ? CFG.pointer : '';
  let RELAY = LOCAL ? (POINTER ? '' : qs.get('relay') || `ws://${location.hostname}:5199/wisp/`) : CFG.relay || '';
  /** Read the pointer. Leaves RELAY alone when the pointer cannot be read; '' in it means switched off. */
  const findRelay = async () => {
    if (!POINTER) return;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    try {
      // (the ?v= changes twice a minute: the host caches the file for five)
      const d = await (await fetch(POINTER + '?v=' + Math.floor(Date.now() / 30000), { signal: ctl.signal, cache: 'no-store' })).json();
      if (d && typeof d.relay === 'string' && (d.relay === '' || /^wss:\/\/[a-z0-9.-]+\/wisp\/$/.test(d.relay))) RELAY = d.relay;
    } catch { /* keep what we have */ } finally { clearTimeout(t); }
  };

  const ENGINES = {
    google: { name: 'Google', search: 'https://www.google.com/search?q=%s', suggest: 'https://suggestqueries.google.com/complete/search?client=firefox&oe=utf-8&q=%s' },
    startpage: { name: 'Startpage', search: 'https://www.startpage.com/sp/search?query=%s', suggest: 'https://suggestqueries.google.com/complete/search?client=firefox&oe=utf-8&q=%s' },
    duckduckgo: { name: 'DuckDuckGo', search: 'https://duckduckgo.com/?q=%s', suggest: 'https://duckduckgo.com/ac/?type=list&q=%s' },
    bing: { name: 'Bing', search: 'https://www.bing.com/search?q=%s', suggest: 'https://duckduckgo.com/ac/?type=list&q=%s' },
  };
  // Google answers a search that arrives through a relay with a robot check more often than not. When it
  // does, the same search is sent to Startpage (which serves Google's results), and for a while later
  // searches go there directly instead of bouncing off Google first.
  const GOOGLE_REST = 20 * 60e3;
  let googleSaidNo = 0;
  const searchUrl = (q, key = engineKey) => ENGINES[key === 'google' && Date.now() - googleSaidNo < GOOGLE_REST ? 'startpage' : key].search.replace('%s', encodeURIComponent(q));
  /** The words of a search that Google turned into its robot-check page, or null for any other address. */
  const googleCheck = (url) => {
    try {
      const u = new URL(url);
      if (!/(^|\.)google\.[a-z.]+$/.test(u.hostname) || !u.pathname.startsWith('/sorry')) return null;
      return new URL(u.searchParams.get('continue')).searchParams.get('q');
    } catch { return null; }
  };
  let engineKey = store.get('engine', 'google');
  if (!ENGINES[engineKey]) engineKey = 'google';
  const engine = () => ENGINES[engineKey];

  const DEFAULT_SHORTCUTS = [
    // (YouTube and Reddit only work through a relay on a home connection: they turn a cloud server away)
    ['Google', 'https://www.google.com/'], ['YouTube', 'https://www.youtube.com/'], ['Wikipedia', 'https://www.wikipedia.org/'], ['Reddit', 'https://www.reddit.com/'],
    ['Twitch', 'https://www.twitch.tv/'], ['Discord', 'https://discord.com/app'], ['Spotify', 'https://open.spotify.com/'], ['ChatGPT', 'https://chatgpt.com/'],
  ].map(([name, url]) => ({ name, url }));
  let shortcuts = store.get('shortcuts', null) || DEFAULT_SHORTCUTS.slice();
  let history = store.get('history', []);

  // ---- elements ----
  const tabsEl = $('#tabs'), stage = $('#stage'), ntp = $('#ntp'), omni = $('#omni'), address = $('#address'), ntpForm = $('#ntp-form'), ntpQ = $('#ntp-q');
  const backB = $('#back'), fwdB = $('#forward'), reloadB = $('#reload'), starB = $('#star'), menuB = $('#menu-btn'), menu = $('#menu');
  const info = $('#info'), progress = $('#progress'), suggestEl = $('#suggest'), notice = $('#notice'), toastEl = $('#toast');

  // ---- small helpers ----
  const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const pretty = (url) => url.replace(/^https:\/\//, '').replace(/^([^/?#]+)\/$/, '$1');
  /** What was typed, as an address: '' when it is words to search for. */
  const asAddress = (text) => {
    const t = text.trim();
    if (/^https?:\/\//i.test(t)) return t;
    if (t && !/\s/.test(t) && (/^localhost(:\d+)?(\/|$)/i.test(t) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#].*)?$/.test(t))) return 'https://' + t;
    return '';
  };
  const isAddress = (text) => !!asAddress(text);
  /** What was typed: an address to go to, or words to search for. */
  const resolve = (text) => asAddress(text) || (text.trim() ? searchUrl(text.trim()) : '');
  /** The real address behind one of our own ./~/… addresses. */
  const unproxy = (href) => {
    try {
      const u = new URL(href, location.href);
      if (u.origin !== location.origin || !u.pathname.startsWith(PREFIX)) return href;
      return decodeURIComponent(u.pathname.slice(PREFIX.length).split('/').slice(2).join('/')) || href;
    } catch { return href; }
  };
  let toastT = 0;
  const toast = (text) => {
    toastEl.textContent = text; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('on'), 2600);
  };

  // ---- the engine: service worker + Scramjet + the relay connection, started once ----
  class Stop extends Error { constructor(why) { super(why); this.why = why; } }
  const WHY = {
    norelay: 'The web relay isn’t set up yet, so pages can’t load.',
    nosw: 'This window blocks what the browser needs to run (service workers). Try a normal, non-private window.',
    relay: POINTER ? 'Can’t reach the relay. It runs on a computer at home, so it may be off right now. Try again in a bit.' : 'Can’t reach the relay. Check your connection, then try again.',
    start: 'The browser couldn’t start. Try again.',
  };
  const loadScript = (src) => new Promise((ok, no) => {
    const s = el('script'); s.src = src; s.onload = () => ok(); s.onerror = () => no(new Stop('start'));
    document.head.append(s);
  });
  const registerSw = async () => {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    const sw = reg.active || reg.waiting || reg.installing;
    if (sw.state !== 'activated') await new Promise((ok) => sw.addEventListener('statechange', function on() { if (sw.state === 'activated') { sw.removeEventListener('statechange', on); ok(); } }));
    return reg.active;
  };
  /** Is the relay up? (Also wakes it: it sleeps when nobody is using it.) */
  const ping = async () => {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 12000);
    try { const r = await fetch(RELAY.replace(/^ws/, 'http').replace(/wisp\/$/, ''), { signal: ctl.signal, cache: 'no-store' }); if (!r.ok) throw 0; }
    catch { throw new Stop('relay'); } finally { clearTimeout(t); }
  };

  let E = null, starting = null;
  const start = () => starting || (starting = (async () => {
    if (!RELAY && !POINTER) throw new Stop('norelay');
    if (!('serviceWorker' in navigator)) throw new Stop('nosw');
    const up = findRelay().then(() => { if (!RELAY) throw new Stop('relay'); return ping(); });
    up.catch(() => {});
    let sw;
    try {
      sw = await registerSw();
      for (const f of ['v/scramjet.js', 'v/controller.api.js', 'v/scramjet-utils.js', 'v/libcurl.js']) await loadScript(f);
    } catch (e) { throw e instanceof Stop ? e : new Stop(e && e.name === 'SecurityError' ? 'nosw' : 'start'); }
    await up;
    const C = window.$scramjetController, U = window.$scramjetUtils;
    Object.assign(C.config, { prefix: PREFIX, scramjetPath: ROOT.pathname + 'v/scramjet.js', injectPath: ROOT.pathname + 'v/controller.inject.js', wasmPath: ROOT.pathname + 'v/scramjet.wasm' });
    const transport = new window.LibcurlTransport.LibcurlClient({ wisp: RELAY });
    const controller = new C.Controller({ serviceworker: sw, transport });
    await controller.wait();
    if (!transport.ready) await transport.init();
    // a newer sw.js took over (a deploy): introduce this page to it
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!navigator.serviceWorker.controller) return;
      controller.serviceWorkerController = navigator.serviceWorker.controller;
      try { controller.setupMessagePort(); } catch { /* the next request retries */ }
    });

    /** What the shell needs to hear from each page a tab shows. */
    class ShellPlugin extends C.ManagedPlugin {
      constructor(tab) { super('apex-shell', []); this.tab = tab; }
      install(frame) {
        super.install(frame);
        this.tap(frame.hooks.init.post, (ctx) => onWindow(this.tab, ctx));
        this.tap(frame.hooks.error.request, async (ctx, props) => {
          const d = ctx.rawrequest.destination;
          props.suppressError = true;
          if (d !== 'iframe' && d !== 'document') return;
          // a page that would not load may mean the relay has moved: if it has, follow it and load the page again
          const body = (await moveRelay()) ? AGAIN : errorPage(unproxy(ctx.rawrequest.rawUrl), ctx.error);
          props.setResponse = { body, status: 502, statusText: 'Bad Gateway', headers: [['Content-Type', 'text/html; charset=utf-8'], ['Cache-Control', 'no-store']] };
        });
      }
    }
    E = { C, U, controller, transport, ShellPlugin, cache: new U.HttpCachePlugin() };
    return E;
  })().catch((e) => { starting = null; throw e instanceof Stop ? e : new Stop('start'); }));

  /** Has the relay moved (a restarted tunnel has a new address)? If so connect to the new one. */
  let movedAt = 0;
  const moveRelay = async () => {
    if (!POINTER || !E || Date.now() - movedAt < 15000) return false;
    movedAt = Date.now();
    const was = RELAY;
    await findRelay();
    if (!RELAY) { RELAY = was; return false; }
    if (RELAY === was) return false;
    try {
      const transport = new window.LibcurlTransport.LibcurlClient({ wisp: RELAY });
      await transport.init();
      E.controller.setTransport(transport); E.transport = transport;
      return true;
    } catch { RELAY = was; return false; }
  };
  const AGAIN = '<!doctype html><meta charset="utf-8"><meta name="color-scheme" content="dark"><title>Reconnecting</title><style>html{background:#0f1014}</style><script>location.reload()</script>';

  const showNotice = (why) => {
    notice.hidden = !why;
    if (!why) return;
    $('p', notice).textContent = WHY[why] || WHY.start;
    $('button', notice).hidden = why === 'norelay' || why === 'nosw';
  };
  const warm = () => start().then(() => { showNotice(''); drawShortcuts(); drawRecent(); }, (e) => showNotice(e.why));
  $('button', notice).addEventListener('click', () => { showNotice(''); warm(); });

  /** The page a tab shows when its address could not be loaded. Runs as a plain page inside the tab. */
  const errorPage = (url, err) => {
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const h = host(url) || 'This site';
    const detail = String((err && err.message) || err || '').slice(0, 160);
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><title>Can’t reach ${esc(h)}</title>
<style>html{background:#0f1014;color:#ecebeb;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}body{margin:0}main{width:min(480px,100% - 48px);margin:0 auto;padding:18vh 0 48px}
h1{margin:0 0 8px;font-size:28px;line-height:1.15;font-weight:600;letter-spacing:-.01em}p{margin:0 0 24px;color:#b3b1b3}button{height:40px;padding:0 20px;border:0;border-radius:20px;background:#ecebeb;color:#0f1014;font:600 15px system-ui,sans-serif;cursor:pointer}
button:active{transform:scale(.97)}code{display:block;margin-top:32px;color:#8a888b;font:12px/1.5 ui-monospace,Menlo,monospace;overflow-wrap:anywhere}</style>
<main hidden><h1>This site can’t be reached</h1><p><b>${esc(h)}</b> didn’t answer. Check the address for typos, or try again in a moment.</p><button onclick="location.reload()">Try again</button>${detail ? `<code>${esc(detail)}</code>` : ''}</main>
<script>if(parent===top)document.querySelector("main").hidden=false</script></html>`;
  };

  // ---- favicons (fetched through the relay like everything else, then kept) ----
  const favs = store.get('fav', {});
  const favWait = new Map();
  const blobUrl = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(blob); });
  const favicon = (h) => {
    if (!h) return Promise.resolve(null);
    if (h in favs) return Promise.resolve(favs[h]);
    if (favWait.has(h)) return favWait.get(h);
    const p = (async () => {
      const e = await start();
      let url = new URL('https://www.google.com/s2/favicons?sz=64&domain=' + encodeURIComponent(h)), res;
      for (let hop = 0; hop < 4; hop++) {
        res = await e.transport.request(url, 'GET', null, [['accept', 'image/*'], ['user-agent', navigator.userAgent]], undefined);
        const loc = res.status >= 300 && res.status < 400 && (res.headers.find(([k]) => k.toLowerCase() === 'location') || [])[1];
        if (!loc) break;
        url = new URL(loc, url);
      }
      if (res.status !== 200) return null;
      const blob = await new Response(res.body).blob();
      if (!blob.size || blob.size > 24000) return null;
      const type = (res.headers.find(([k]) => k.toLowerCase() === 'content-type') || [])[1] || 'image/png';
      return blobUrl(new Blob([blob], { type }));
    })().then((d) => {
      favs[h] = d;
      const keys = Object.keys(favs);
      for (const k of keys.slice(0, Math.max(0, keys.length - 160))) delete favs[k];
      store.set('fav', favs);
      return d;
    }, () => null).finally(() => favWait.delete(h));
    favWait.set(h, p);
    return p;
  };
  /** Fill a .fav / .ic slot with a site's icon, a globe until (or unless) there is one. */
  const setFav = (slot, url) => {
    const h = host(url);
    if (slot.dataset.h === h) return;
    slot.dataset.h = h;
    const put = (d) => {
      if (slot.dataset.h !== h) return;
      if (!d) { slot.innerHTML = ICON.globe; return; }
      const img = el('img'); img.alt = ''; img.src = d; slot.replaceChildren(img);
    };
    put(h in favs ? favs[h] : null);
    if (h && !(h in favs)) favicon(h).then(put);
  };

  // ---- history ----
  const remember = (url, title) => {
    if (!/^https?:/.test(url)) return;
    const was = history.find((x) => x.u === url);
    history = history.filter((x) => x.u !== url);
    history.unshift({ u: url, t: title || (was && was.t) || '', d: Date.now() });
    history.length = Math.min(history.length, 200);
    store.set('history', history);
  };

  // ---- tabs ----
  /** @type {{id:number, el:HTMLElement, fav:HTMLElement, tt:HTMLElement, view:HTMLIFrameElement|null, frame:any, url:string, title:string, loading:boolean, hist:{url:string,y:number}[], hi:number, pending:boolean, lazy:boolean, p:number, lost:number}[]} */
  let tabs = [];
  let active = null, seq = 0;

  const saveSession = () => store.set('session', { urls: tabs.map((t) => t.url), on: tabs.indexOf(active) });

  const newTab = (url = '', { on = true, lazy = false, after = null } = {}) => {
    const t = { id: ++seq, url: '', title: '', loading: false, view: null, frame: null, hist: [{ url: '', y: 0 }], hi: 0, pending: false, lazy: false, p: 0, lost: 0, loadT: 0, note: null, letCheck: false, touched: false };
    t.el = el('div', 'tab'); t.el.setAttribute('role', 'tab'); t.el.tabIndex = 0;
    t.fav = el('span', 'fav'); t.tt = el('span', 'tt', 'New tab');
    const x = el('button', 'x'); x.innerHTML = ICON.x; x.title = 'Close tab (Alt+W)'; x.setAttribute('aria-label', 'Close tab');
    t.el.append(t.fav, t.tt, x);
    t.el.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    t.el.addEventListener('click', (e) => { if (e.target.closest('.x')) closeTab(t); else activate(t); });
    t.el.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(t); });
    t.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(t); } });
    const at = after ? tabs.indexOf(after) + 1 : tabs.length;
    tabs.splice(at, 0, t);
    tabsEl.insertBefore(t.el, tabsEl.children[at] || null);
    setFav(t.fav, '');
    if (url) {
      t.url = url; t.hist = [{ url, y: 0 }]; t.lazy = true;
      t.tt.textContent = host(url) || url; setFav(t.fav, url);
    }
    if (on) activate(t);
    else if (url && !lazy) load(t);
    saveSession();
    return t;
  };

  const dropView = (t) => {
    if (!t.view) return;
    if (E) { const i = E.controller.frames.indexOf(t.frame); if (i >= 0) E.controller.frames.splice(i, 1); }
    t.view.remove(); t.view = null; t.frame = null;
  };

  const closeTab = (t) => {
    const i = tabs.indexOf(t);
    if (i < 0) return;
    dropView(t); t.el.remove(); tabs.splice(i, 1); clearTimeout(t.loadT);
    if (!tabs.length) { newTab(); return; }
    if (active === t) activate(tabs[Math.min(i, tabs.length - 1)]);
    saveSession();
  };

  const activate = (t) => {
    if (active === t) return;
    closeSuggest();
    if (active) { active.el.classList.remove('on'); active.el.setAttribute('aria-selected', 'false'); if (active.view) active.view.classList.remove('on'); }
    active = t;
    t.el.classList.add('on'); t.el.setAttribute('aria-selected', 'true');
    t.el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (t.lazy) load(t);
    paint();
    if (!t.url) ntpQ.focus({ preventScroll: true });
    saveSession();
  };

  /** Bring the chrome in line with the active tab. */
  const paint = () => {
    const t = active;
    if (!t) return;
    const onNtp = !t.url;
    ntp.classList.toggle('on', onNtp);
    for (const o of tabs) if (o.view) o.view.classList.toggle('on', o === t && !onNtp);
    if (document.activeElement !== address) address.value = onNtp ? '' : pretty(t.url);
    address.placeholder = ntpQ.placeholder = `Search ${engine().name} or type a URL`;
    omni.dataset.state = onNtp ? 'search' : t.url.startsWith('https:') ? 'secure' : 'open';
    backB.disabled = t.hi <= 0; fwdB.disabled = t.hi >= t.hist.length - 1; reloadB.disabled = onNtp;
    reloadB.classList.toggle('busy', t.loading);
    reloadB.title = t.loading ? 'Stop' : 'Reload (Alt+R)'; reloadB.setAttribute('aria-label', t.loading ? 'Stop' : 'Reload');
    starB.hidden = onNtp;
    const saved = !onNtp && shortcuts.some((s) => host(s.url) === host(t.url));
    starB.setAttribute('aria-pressed', String(saved));
    starB.title = saved ? 'Remove from shortcuts' : 'Add to shortcuts'; starB.setAttribute('aria-label', starB.title);
    document.title = onNtp ? 'Web' : t.title || host(t.url) || 'Web';
    progress.classList.toggle('on', t.loading);
    progress.style.setProperty('--p', String(t.loading ? t.p : 1));
    info.hidden = onNtp || t.note == null;
  };

  const setTitle = (t, title) => {
    title = (title || '').trim();
    if (t.title === title) return;
    t.title = title;
    t.tt.textContent = title || host(t.url) || (t.url ? t.url : 'New tab');
    t.el.title = title || t.url;
    if (title && t.url) { const hEntry = history.find((x) => x.u === t.url); if (hEntry && hEntry.t !== title) { hEntry.t = title; store.set('history', history); } }
    if (t === active) paint();
  };

  const setLoading = (t, on) => {
    clearTimeout(t.loadT);
    if (on) { if (!t.loading) t.p = 0.08; t.loadT = setTimeout(() => setLoading(t, false), 25000); }   // (a download never fires `load`)
    t.loading = on;
    t.el.classList.toggle('busy', on);
    if (t === active) paint();
  };
  setInterval(() => {
    for (const t of tabs) {
      if (t.loading) t.p += (0.92 - t.p) * 0.07;
      if (t.view && t.url) { try { const d = t.view.contentDocument; if (d && d.readyState !== 'loading') setTitle(t, d.title); } catch { /* mid-navigation */ } }
    }
    if (active && active.loading) progress.style.setProperty('--p', String(active.p));
  }, 250);

  /** Put the address a tab already holds (t.hist[t.hi]) on screen. */
  const load = async (t) => {
    t.lazy = false;
    const url = t.hist[t.hi].url;
    t.url = url;
    if (!url) { dropView(t); setLoading(t, false); setTitle(t, ''); t.tt.textContent = 'New tab'; setFav(t.fav, ''); paint(); saveSession(); return; }
    setFav(t.fav, url); setTitle(t, ''); setLoading(t, true); paint(); saveSession();
    let e;
    try { e = await start(); } catch (err) {
      // nothing to load with: back to the start page, which says why
      t.hist.splice(t.hi, 1); t.hi = Math.max(0, t.hi - 1); if (!t.hist.length) t.hist = [{ url: '', y: 0 }];
      showNotice(err.why); toast(WHY[err.why] || WHY.start);
      return load(t);
    }
    if (!tabs.includes(t) || t.hist[t.hi].url !== url) return;
    if (!t.view) {
      const f = el('iframe', 'view');
      f.title = 'Web page';
      f.setAttribute('allow', 'autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; picture-in-picture; gamepad');
      stage.append(f);
      t.view = f;
      t.frame = e.controller.createFrame(f, { plugins: [e.cache, new e.U.UrlWatcherPlugin((u) => onUrl(t, u)), new e.U.CatchEscapedLinksPlugin((u) => new URL('?go=' + encodeURIComponent(u.href), ROOT)), new e.ShellPlugin(t)] });
      f.addEventListener('load', () => onLoad(t));
    }
    t.pending = true; t.touched = false;
    t.frame.go(url);
    paint();
  };

  /** Go somewhere new in a tab: what was typed, or an address. */
  const navigate = (t, text) => {
    const url = resolve(text);
    if (!url) return;
    closeSuggest();
    keepScroll(t);
    t.hist.length = t.hi + 1;
    t.hist.push({ url, y: 0 }); t.hi++;
    if (t.hist.length > 60) { t.hist.shift(); t.hi--; }
    t.note = null;
    address.blur(); ntpQ.blur(); ntpQ.value = '';
    load(t);
  };
  const travel = (t, by) => {
    const i = t.hi + by;
    if (i < 0 || i >= t.hist.length) return;
    keepScroll(t);
    t.hi = i; t.note = null;
    load(t);
  };
  const keepScroll = (t) => { try { if (t.view && t.hist[t.hi]) t.hist[t.hi].y = t.view.contentWindow.scrollY || 0; } catch { /* no page */ } };

  /** A page in the tab says where it is: a load we asked for arriving, or the page moving on by itself. */
  const onUrl = (t, url) => {
    if (!tabs.includes(t)) return;
    const q = googleCheck(url);
    if (q != null) {
      if (t.letCheck) t.letCheck = false;   // asked to see Google's own page: show the check this once
      else {
        googleSaidNo = Date.now();
        t.note = q;
        t.hist[t.hi].url = ENGINES.startpage.search.replace('%s', encodeURIComponent(q));
        setTimeout(() => load(t), 0);
        return;
      }
    }
    // A page that moves on by itself, before anyone has touched it, is a redirect: it takes the place of
    // the entry it came from, so Back does not land on a page that only bounces forward again.
    if (t.pending || !t.touched) { t.pending = false; t.hist[t.hi].url = url; }
    else if (t.hist[t.hi].url !== url) {
      t.hist.length = t.hi + 1; t.hist.push({ url, y: 0 }); t.hi++;
      if (t.hist.length > 60) { t.hist.shift(); t.hi--; }
    }
    t.touched = false;
    if (t.url !== url) setTitle(t, '');
    t.url = url; t.lost = 0;
    setFav(t.fav, url);
    remember(url, '');
    if (t === active) paint();
    saveSession();
  };
  const onLoad = (t) => {
    if (!t.view) return;
    t.pending = false;
    setLoading(t, false);
    const y = t.hist[t.hi] && t.hist[t.hi].y;
    if (y) { try { t.view.contentWindow.scrollTo(0, y); } catch { /* gone */ } }
    try { setTitle(t, t.view.contentDocument.title); } catch { /* gone */ }
    drawRecent();
  };

  /** Every window a tab's page creates (the page and the frames inside it) reports here once. */
  const onWindow = (t, ctx) => {
    const w = ctx.window;
    try {
      w.addEventListener('keydown', onKey, true);
      w.addEventListener('pointerdown', () => { t.touched = true; closeMenu(); closeSuggest(); }, true);
      w.addEventListener('keydown', () => { t.touched = true; }, true);
      w.addEventListener('mousemove', (e) => { if (document.body.classList.contains('full') && ctx.isTopLevel) $('#chrome').classList.toggle('peek', e.clientY < 6); }, { passive: true });
      const open = (e) => {
        const a = e.target && e.target.closest && e.target.closest('a[href]');
        if (!a) return;
        const wantsNew = e.button === 1 || e.metaKey || e.ctrlKey || (e.button === 0 && /^_blank$/i.test(a.target || ''));
        if (!wantsNew || e.defaultPrevented) return;
        const url = unproxy(a.href);
        if (!/^https?:\/\//i.test(url)) return;
        e.preventDefault(); e.stopPropagation();
        newTab(url, { on: !(e.button === 1 || e.metaKey || e.ctrlKey), after: t });
      };
      w.addEventListener('click', open, true);
      w.addEventListener('auxclick', open, true);
      if (ctx.isTopLevel) w.addEventListener('beforeunload', () => { keepScroll(t); setLoading(t, true); });
    } catch { /* a window we may not touch: it just has no shortcuts */ }
  };

  // the service worker lost track of this page for good: say hello again and retry the tab once
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.apexweb !== 'lost') return;
    const t = tabs.find((x) => x.view && x.view.contentWindow === e.source);
    if (!t || !E || t.lost++ > 1) return;
    try { E.controller.setupMessagePort(); } catch { /* retried below anyway */ }
    setTimeout(() => { if (t.view) { t.pending = true; t.frame.go(e.data.url || t.url); } }, 300);
  });

  // ---- toolbar ----
  backB.addEventListener('click', () => travel(active, -1));
  fwdB.addEventListener('click', () => travel(active, 1));
  reloadB.addEventListener('click', () => {
    const t = active;
    if (!t.url) return;
    if (t.loading) { try { t.view.contentWindow.stop(); } catch { /* nothing to stop */ } setLoading(t, false); return; }
    if (!t.view) return load(t);
    setLoading(t, true);
    try { t.frame.reload(); } catch { load(t); }
  });
  $('#new-tab').addEventListener('click', () => newTab());
  $('#info-google').addEventListener('click', () => {
    const t = active, q = t.note;
    if (q == null) return;
    t.note = null; t.letCheck = true; googleSaidNo = 0;
    navigate(t, ENGINES.google.search.replace('%s', encodeURIComponent(q)));
  });
  $('#info-x').addEventListener('click', () => { active.note = null; paint(); });
  starB.addEventListener('click', () => {
    const t = active, h = host(t.url);
    if (!h) return;
    const i = shortcuts.findIndex((s) => host(s.url) === h);
    if (i >= 0) { shortcuts.splice(i, 1); toast('Removed from shortcuts'); }
    else {
      if (shortcuts.length >= 24) return toast('Shortcuts are full. Remove one first.');
      // en.wikipedia.org -> Wikipedia, bbc.co.uk -> Bbc: the site's own name, not the page's title
      const parts = h.split('.'), at = parts.length > 2 && /^(co|com|org|net|gov|ac|edu)$/.test(parts[parts.length - 2]) ? parts.length - 3 : parts.length - 2;
      const name = parts[Math.max(0, at)] || h;
      shortcuts.push({ name: name[0].toUpperCase() + name.slice(1), url: new URL(t.url).origin + '/' }); toast('Added to shortcuts');
    }
    store.set('shortcuts', shortcuts); drawShortcuts(); paint();
  });

  address.addEventListener('focus', () => { if (active.url) address.value = active.url; address.select(); });
  address.addEventListener('blur', () => { closeSuggest(); paint(); });
  omni.addEventListener('submit', (e) => { e.preventDefault(); navigate(active, picked() || address.value); });
  ntpForm.addEventListener('submit', (e) => { e.preventDefault(); navigate(active, picked() || ntpQ.value); });
  ntpQ.addEventListener('blur', closeSuggest);

  // ---- suggestions (shared by the address bar and the start page's field) ----
  let sg = { input: null, rows: [], at: -1, typed: '', n: 0, timer: 0 };
  const picked = () => (sg.at >= 0 && sg.rows[sg.at] ? sg.rows[sg.at].go : '');
  function closeSuggest() { suggestEl.hidden = true; sg.rows = []; sg.at = -1; sg.n++; clearTimeout(sg.timer); }
  const remote = async (q, n) => {
    if (!E) return [];
    try {
      const res = await E.transport.request(new URL(engine().suggest.replace('%s', encodeURIComponent(q))), 'GET', null, [['accept', 'application/json, */*'], ['user-agent', navigator.userAgent]], undefined);
      if (n !== sg.n || res.status !== 200) return [];
      const data = JSON.parse(await new Response(res.body).text());
      return Array.isArray(data[1]) ? data[1].filter((s) => typeof s === 'string').slice(0, 6) : [];
    } catch { return []; }
  };
  const drawSuggest = () => {
    const form = sg.input.form, r = form.getBoundingClientRect();
    suggestEl.style.left = r.left + 'px'; suggestEl.style.top = r.bottom + 6 + 'px'; suggestEl.style.width = r.width + 'px';
    suggestEl.replaceChildren(...sg.rows.map((row, i) => {
      const d = el('div', 'sg' + (i === sg.at ? ' on' : '')); d.setAttribute('role', 'option'); d.setAttribute('aria-selected', String(i === sg.at));
      if (row.kind === 'page') { const f = el('span', 'fav'); setFav(f, row.go); d.append(f); } else d.innerHTML = row.kind === 'go' ? ICON.globe : ICON.search;
      d.append(el('span', 'tt', row.text));
      if (row.note) d.append(el('span', 'ho', row.note));
      d.addEventListener('mousedown', (e) => e.preventDefault());
      d.addEventListener('click', () => navigate(active, row.go));
      return d;
    }));
    suggestEl.hidden = !sg.rows.length;
  };
  const suggest = (input) => {
    const q = input.value.trim(), n = ++sg.n;
    sg.input = input; sg.typed = input.value; sg.at = -1;
    clearTimeout(sg.timer);
    if (!q) { sg.rows = []; suggestEl.hidden = true; return; }
    const lead = isAddress(q) ? { kind: 'go', text: pretty(asAddress(q)), note: 'Open', go: q } : { kind: 'search', text: q, note: engine().name + ' Search', go: q };
    const ql = q.toLowerCase();
    const pages = history.filter((x) => x.u.toLowerCase().includes(ql) || (x.t || '').toLowerCase().includes(ql)).slice(0, 3)
      .map((x) => ({ kind: 'page', text: x.t || host(x.u), note: pretty(x.u), go: x.u }));
    sg.rows = [lead, ...pages];
    drawSuggest();
    sg.timer = setTimeout(async () => {
      const more = (await remote(q, n)).filter((s) => s.toLowerCase() !== ql).slice(0, 5).map((s) => ({ kind: 'search', text: s, go: s }));
      if (n !== sg.n || !more.length) return;
      sg.rows = [lead, ...pages, ...more];
      drawSuggest();
    }, 110);
  };
  for (const input of [address, ntpQ]) {
    input.addEventListener('input', () => suggest(input));
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!suggestEl.hidden) { e.preventDefault(); input.value = sg.typed; closeSuggest(); }
        else if (input === address) { address.blur(); if (active.view) active.view.focus(); }
        return;
      }
      if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || !sg.rows.length || sg.input !== input) return;
      e.preventDefault();
      const n = sg.rows.length + 1, cur = sg.at < 0 ? n - 1 : sg.at;
      const next = (cur + (e.key === 'ArrowDown' ? 1 : -1) + n) % n;
      sg.at = next === n - 1 ? -1 : next;
      input.value = sg.at < 0 ? sg.typed : sg.rows[sg.at].kind === 'page' ? sg.rows[sg.at].go : sg.rows[sg.at].text;
      drawSuggest();
    });
  }
  addEventListener('resize', () => { if (!suggestEl.hidden) drawSuggest(); });

  // ---- start page ----
  function drawShortcuts() {
    $('#shortcuts').replaceChildren(...shortcuts.map((s) => {
      const a = el('a', 'sc'); a.href = s.url;
      const ic = el('span', 'ic'); setFav(ic, s.url);
      const rm = el('button', 'rm'); rm.type = 'button'; rm.innerHTML = ICON.x; rm.title = 'Remove'; rm.setAttribute('aria-label', 'Remove ' + s.name);
      a.append(ic, el('span', 'nm', s.name), rm);
      a.addEventListener('click', (e) => {
        e.preventDefault();
        if (e.target.closest('.rm')) { shortcuts = shortcuts.filter((x) => x !== s); store.set('shortcuts', shortcuts); drawShortcuts(); return; }
        if (e.metaKey || e.ctrlKey) newTab(s.url, { on: false, after: active }); else navigate(active, s.url);
      });
      return a;
    }));
    $('#sec-shortcuts').hidden = !shortcuts.length;
  }
  function drawRecent() {
    const seen = new Set(), rows = [];
    for (const x of history) { const k = host(x.u) + '|' + (x.t || x.u); if (seen.has(k)) continue; seen.add(k); rows.push(x); if (rows.length === 5) break; }
    $('#sec-recent').hidden = !rows.length;
    $('#recent').replaceChildren(...rows.map((x) => {
      const li = el('li'), a = el('a'); a.href = x.u;
      const f = el('span', 'fav'); setFav(f, x.u);
      a.append(f, el('span', 'tt', x.t || host(x.u)), el('span', 'ho', host(x.u)));
      a.addEventListener('click', (e) => { e.preventDefault(); if (e.metaKey || e.ctrlKey) newTab(x.u, { on: false, after: active }); else navigate(active, x.u); });
      li.append(a);
      return li;
    }));
  }
  $('#clear-recent').addEventListener('click', () => { history = []; store.set('history', history); drawRecent(); });

  // ---- menu ----
  const drawEngines = () => $('#engines').replaceChildren(...Object.entries(ENGINES).map(([k, e]) => {
    const b = el('button', '', e.name); b.type = 'button'; b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(k === engineKey));
    b.addEventListener('click', () => { engineKey = k; googleSaidNo = 0; store.set('engine', k); drawEngines(); paint(); closeMenu(); toast('Searching with ' + e.name); });
    return b;
  }));
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; menuB.setAttribute('aria-expanded', 'false'); }
  menuB.addEventListener('click', () => { menu.hidden = !menu.hidden; menuB.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) $('button', menu).focus(); });
  addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !menuB.contains(e.target)) closeMenu(); });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); menuB.focus(); } });
  // it also closes when Escape is pressed anywhere, or when focus moves on to something else
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  addEventListener('focusin', (e) => { if (!menu.hidden && !menu.contains(e.target) && !menuB.contains(e.target)) closeMenu(); });
  menu.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    closeMenu();
    if (act.dataset.act === 'fullscreen') {
      if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast('Full screen isn’t available here'));
    } else if (act.dataset.act === 'clear') {
      history = []; store.set('history', history);
      for (const t of tabs.slice()) closeTab(t);
      if (E) {
        try { E.controller.cookieJar.clear(); await E.controller.persistCookies(); } catch { /* nothing saved */ }
        try { await E.cache.bust(); } catch { /* nothing cached */ }
      }
      drawRecent();
      toast('History, cookies and cache cleared');
    }
  });
  document.addEventListener('fullscreenchange', () => { document.body.classList.toggle('full', !!document.fullscreenElement); $('#chrome').classList.remove('peek'); });
  $('#chrome').addEventListener('mouseleave', () => $('#chrome').classList.remove('peek'));

  // ---- keys (the same handler listens inside every page a tab shows) ----
  function onKey(e) {
    if (!e.altKey || e.ctrlKey || e.metaKey) return;
    const typing = e.target && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName || ''));
    const c = e.code;
    if (c === 'KeyT') newTab();
    else if (c === 'KeyW') closeTab(active);
    else if (c === 'KeyL') { address.focus(); }
    else if (c === 'KeyR') reloadB.click();
    else if (c === 'ArrowLeft' && !typing) travel(active, -1);
    else if (c === 'ArrowRight' && !typing) travel(active, 1);
    else if (/^Digit[1-9]$/.test(c)) { const t = c === 'Digit9' ? tabs[tabs.length - 1] : tabs[+c.slice(5) - 1]; if (t) activate(t); }
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  addEventListener('keydown', onKey, true);

  if (LOCAL) window.__web = { get E() { return E; }, get tabs() { return tabs; }, start };   // for the console, on a dev machine only

  // ---- go ----
  drawEngines(); drawShortcuts(); drawRecent();
  const was = store.get('session', null), goto = qs.get('go');
  if (was && Array.isArray(was.urls) && was.urls.some(Boolean)) {
    was.urls.slice(0, 20).forEach((u) => newTab(typeof u === 'string' && /^https?:/.test(u) ? u : '', { on: false, lazy: true }));
    if (!goto) activate(tabs[Math.min(Math.max(0, was.on | 0), tabs.length - 1)]);
  }
  if (goto) {
    window.history.replaceState(null, '', location.pathname);
    newTab(resolve(goto));
  }
  if (!tabs.length) newTab();
  warm();
})();
