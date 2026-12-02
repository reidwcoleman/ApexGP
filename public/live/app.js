// Sports Hub Live: the day's sports stories on a front page, and tabs to read them in, with an address bar
// for any other page. Pages arrive over the live feed (../../feeds/server.js) and are shown by the page
// frames in lib/ (see lib/NOTICE.md), so every page a tab shows lives in an <iframe> on this origin under
// ./story/ and is served by sw.js.
//
// The feed server is a computer at home behind tunnels that come and go, so most of the care here goes
// into the connection: find an address that answers, keep checking it, move to another when it stops, and
// load again whatever was waiting. The reader should only ever see "reconnecting".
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
    go: svg('M4 10h12M11 5l5 5-5 5'),
    x: svg('m5 5 10 10M15 5 5 15'),
  };
  const store = {
    get(k, d) { try { const v = localStorage.getItem('hub.live.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('hub.live.' + k, JSON.stringify(v)); } catch { /* full or blocked: carry on without saving */ } },
  };

  // ---- where things are ----
  const ROOT = new URL('./', location.href);
  const PREFIX = ROOT.pathname + 'story/';
  const qs = new URLSearchParams(location.search);
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const CFG = window.HUB_LIVE || {};

  // words typed in the address bar open DuckDuckGo; its hints fill the drop-down
  const WORDS = 'https://duckduckgo.com/?q=%s', HINTS = 'https://duckduckgo.com/ac/?type=list&q=%s';
  const wordsUrl = (q) => WORDS.replace('%s', encodeURIComponent(q));
  // Google often answers a visitor arriving this way with a robot check. When it does, the same request
  // goes to Startpage (Google's answers, no check) and a note says so.
  const GOOGLE = 'https://www.google.com/search?q=%s', STARTPAGE = 'https://www.startpage.com/sp/search?query=%s';
  /** The words Google turned into its robot-check page, or null for any other address. */
  const googleCheck = (url) => {
    try {
      const u = new URL(url);
      if (!/(^|\.)google\.[a-z.]+$/.test(u.hostname) || !u.pathname.startsWith('/sorry')) return null;
      return new URL(u.searchParams.get('continue')).searchParams.get('q');
    } catch { return null; }
  };

  const DEFAULT_SHORTCUTS = [
    ['ESPN', 'https://www.espn.com/'], ['BBC Sport', 'https://www.bbc.com/sport'], ['Sky Sports', 'https://www.skysports.com/'], ['YouTube', 'https://www.youtube.com/'],
    ['Reddit', 'https://www.reddit.com/'], ['Twitch', 'https://www.twitch.tv/'], ['Spotify', 'https://open.spotify.com/'], ['Wikipedia', 'https://www.wikipedia.org/'],
  ].map(([name, url]) => ({ name, url }));
  let shortcuts = store.get('shortcuts', null) || DEFAULT_SHORTCUTS.slice();
  let history = store.get('history', []);

  // ---- elements ----
  const tabsEl = $('#tabs'), stage = $('#stage'), ntp = $('#ntp'), omni = $('#omni'), address = $('#address');
  const backB = $('#back'), fwdB = $('#forward'), reloadB = $('#reload'), starB = $('#star'), menuB = $('#menu-btn'), menu = $('#menu');
  const info = $('#info'), progress = $('#progress'), suggestEl = $('#suggest'), notice = $('#notice'), toastEl = $('#toast');
  const curtain = $('#curtain'), curtainText = $('#curtain-text'), curtainRetry = $('#curtain-retry'), statusEl = $('#status'), menuDot = $('#menu-dot');

  // ---- small helpers ----
  const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
  const pretty = (url) => url.replace(/^https:\/\//, '').replace(/^([^/?#]+)\/$/, '$1');
  /** What was typed, as an address: '' when it is words. */
  const asAddress = (text) => {
    const t = text.trim();
    if (/^https?:\/\//i.test(t)) return t;
    if (t && !/\s/.test(t) && (/^localhost(:\d+)?(\/|$)/i.test(t) || /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(t) || /^\d{1,3}(\.\d{1,3}){3}(:\d+)?([/?#].*)?$/.test(t))) return 'https://' + t;
    return '';
  };
  const isAddress = (text) => !!asAddress(text);
  /** What was typed: an address to go to, or words for DuckDuckGo. */
  const resolve = (text) => asAddress(text) || (text.trim() ? wordsUrl(text.trim()) : '');
  /** The site's own address behind one of our ./story/… addresses. */
  const realUrl = (href) => {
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

  // ============================================================================================
  // The live feed: where it is, and whether it answers
  // ============================================================================================
  // It is either at one fixed address (config.js `fixed`; on a dev machine the local one, or ?feed=wss://…),
  // or behind tunnels whose addresses change. Then config.js names a `list`, a small file of where it can be
  // reached right now (feeds/home.mjs keeps it current). ?feed=list on a dev machine follows the list like
  // the live site does, ?feed=backup uses the backup alone.
  // The backup (config.js `backup`) is the paid cloud copy, with a monthly data cap: it is used only while
  // no home address answers, and left again as soon as one does.
  class Stop extends Error { constructor(why) { super(why); this.why = why; } }
  const FIXED = LOCAL && qs.get('feed') !== 'list' ? (qs.get('feed') === 'backup' ? CFG.backup : qs.get('feed')) || `ws://${location.hostname}:5199/feed/` : (!CFG.list && CFG.fixed) || '';
  const LIST = FIXED ? '' : CFG.list || '';
  const GIST = (LIST.match(/\/([0-9a-f]{20,})\/raw\//) || [])[1] || '';
  const okFeed = (u) => typeof u === 'string' && /^wss?:\/\/[a-z0-9.-]+(:\d+)?\/feed\/$/.test(u);
  const BACKUP = !FIXED && okFeed(CFG.backup) ? CFG.backup : '';
  let feeds = FIXED ? [FIXED] : (store.get('feeds', []) || []).filter(okFeed);   // the addresses last known to work
  let feed = '';                                                                 // the one in use

  const timed = (ms) => { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); return { signal: c.signal, done: () => clearTimeout(t) }; };
  /** Does a feed address answer? Resolves with it, rejects if not. */
  const answers = async (u, ms = 7000) => {
    const t = timed(ms);
    try {
      const r = await fetch(u.replace(/^ws/, 'http').replace(/feed\/$/, ''), { signal: t.signal, cache: 'no-store' });
      if (!r.ok || (await r.json()).ok !== true) throw new Error('no answer');
      return u;
    } finally { t.done(); }
  };
  /** The list's addresses; null when it cannot be read (no internet, or its host is unreachable). */
  const readList = async () => {
    const parse = (d) => (Array.isArray(d.feeds) ? d.feeds : []).filter(okFeed);
    let t = timed(8000);
    // (the ?v= changes three times a minute: the host would otherwise serve a copy up to five minutes old)
    try { return parse(await (await fetch(LIST + '?v=' + Math.floor(Date.now() / 20000), { signal: t.signal, cache: 'no-store' })).json()); } catch { /* try the other door */ } finally { t.done(); }
    if (!GIST) return null;
    t = timed(8000);
    try { return parse(JSON.parse((await (await fetch('https://api.github.com/gists/' + GIST, { signal: t.signal, cache: 'no-store' })).json()).files['feeds.json'].content)); } catch { return null; } finally { t.done(); }
  };
  const keep = (list) => { feeds = list; store.set('feeds', list); };
  /**
   * A home address that answers right now. The ones remembered from last time are tried at once, alongside a
   * fresh read of the list, and whichever answers first wins.
   * Throws Stop: 'off' (the list is empty), 'feed' (listed, none answers), 'list' (cannot be read).
   */
  const findHome = async () => {
    if (FIXED) return answers(FIXED, 12000).catch(() => { throw new Stop('feed'); });
    const fresh = (async () => {
      const list = await readList();
      if (list === null) throw new Stop('list');
      keep(list);
      if (!list.length) throw new Stop('off');
      return Promise.any(list.map((r) => answers(r))).catch(() => { throw new Stop('feed'); });
    })();
    fresh.catch(() => {});
    if (!feeds.length) return fresh;
    return Promise.any([Promise.any(feeds.map((r) => answers(r))), fresh]).catch(() => fresh);
  };
  /** Home first; the backup only when no home address answers (and it is under its cap: it says so). */
  const findFeed = async () => {
    try { return await findHome(); } catch (err) {
      if (BACKUP && (await answers(BACKUP, 8000).then(() => true, () => false))) return BACKUP;
      throw err;
    }
  };

  // ============================================================================================
  // The reader: the service worker, the page frames, the connection to the feed
  // ============================================================================================
  const scripts = {};
  const loadScript = (src) => scripts[src] || (scripts[src] = new Promise((ok, no) => {
    const s = el('script'); s.src = src; s.onload = () => ok(); s.onerror = () => { delete scripts[src]; s.remove(); no(new Stop('start')); };
    document.head.append(s);
  }));
  const within = (p, ms, why) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Stop(why)), ms))]);
  const registerSw = async () => {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    await navigator.serviceWorker.ready;
    const sw = reg.active || reg.waiting || reg.installing;
    if (sw.state !== 'activated') await new Promise((ok) => sw.addEventListener('statechange', function on() { if (sw.state === 'activated') { sw.removeEventListener('statechange', on); ok(); } }));
    return reg.active;
  };
  /** A fresh connection to a feed address. */
  const connect = async (u) => {
    const transport = new window.LibcurlTransport.LibcurlClient({ wisp: u });
    await within(transport.init(), 15000, 'feed');
    return transport;
  };

  let E = null, starting = null;
  const start = () => starting || (starting = (async () => {
    if (!FIXED && !LIST) throw new Stop('nofeed');
    if (!('serviceWorker' in navigator)) throw new Stop('nosw');
    const found = findFeed();
    found.catch(() => {});
    let sw;
    try {
      sw = await within(registerSw(), 15000, 'start');
      for (const f of ['lib/render.js', 'lib/frames.js', 'lib/frames-utils.js', 'lib/net.js']) await loadScript(f);
    } catch (e) { throw e instanceof Stop ? e : new Stop(e && e.name === 'SecurityError' ? 'nosw' : 'start'); }
    feed = await found;
    const C = window.$scramjetController, U = window.$scramjetUtils;
    Object.assign(C.config, { prefix: PREFIX, scramjetPath: ROOT.pathname + 'lib/render.js', injectPath: ROOT.pathname + 'lib/frames-in.js', wasmPath: ROOT.pathname + 'lib/render.wasm' });
    const transport = await connect(feed);
    const controller = new C.Controller({ serviceworker: sw, transport });
    await within(controller.wait(), 12000, 'worker');
    // a newer sw.js took over (a deploy): introduce this page to it
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!navigator.serviceWorker.controller) return;
      controller.serviceWorkerController = navigator.serviceWorker.controller;
      try { controller.setupMessagePort(); } catch { /* the next request retries */ }
    });

    /** What the shell needs to hear from each page a tab shows. */
    class ShellPlugin extends C.ManagedPlugin {
      constructor(tab) { super('hub-live', []); this.tab = tab; }
      install(frame) {
        super.install(frame);
        this.tap(frame.hooks.init.post, (ctx) => onWindow(this.tab, ctx));
        this.tap(frame.hooks.error.request, async (ctx, props) => {
          const d = ctx.rawrequest.destination;
          props.suppressError = true;
          if (d !== 'iframe' && d !== 'document') return;
          props.setResponse = { body: await onFail(this.tab, realUrl(ctx.rawrequest.rawUrl), ctx.error), status: 502, statusText: 'Bad Gateway', headers: [['Content-Type', 'text/html; charset=utf-8'], ['Cache-Control', 'no-store']] };
        });
      }
    }
    E = { C, U, controller, transport, ShellPlugin, cache: new U.HttpCachePlugin() };
    return E;
  })().catch((e) => { starting = null; throw e instanceof Stop ? e : new Stop('start'); }));

  // ---- the connection, as the person sees it ----
  const WHY = {
    nofeed: 'Live isn’t set up yet, so pages can’t open.',
    nosw: 'This window blocks what Live needs (service workers). Open it in a normal, non-private window.',
    off: 'Live is offline for a moment. It reconnects by itself when it’s back.',
    feed: 'Can’t reach Live right now. Reconnecting…',
    list: 'You seem to be offline. Reconnecting when the internet is back…',
    worker: 'Getting Live ready is taking longer than usual. Trying again…',
    start: 'Live couldn’t start. Trying again…',
  };
  const FATAL = { nofeed: 1, nosw: 1 };
  const conn = { state: 'starting', why: '' };   // starting | ok | retrying | stuck
  const setConn = (state, why = '') => {
    if (conn.state === state && conn.why === why) return;
    conn.state = state; conn.why = why;
    const bad = state === 'retrying' || state === 'stuck';
    statusEl.dataset.state = state;
    $('span', statusEl).textContent = state === 'ok' ? 'Connected' : state === 'starting' ? 'Connecting' : state === 'stuck' ? 'Can’t connect' : why === 'off' ? 'Offline, will reconnect' : 'Reconnecting';
    menuDot.hidden = !bad;
    notice.hidden = !bad;
    notice.dataset.state = state;
    if (bad) { $('p', notice).textContent = WHY[why] || WHY.start; $('button', notice).hidden = state === 'stuck'; }
    paintCurtain();
    if (state === 'ok') { for (const t of tabs) if (t.again) retry(t); drawShortcuts(); drawRecent(); }
  };

  // a wait that the "Try now" button, the internet coming back, or returning to the page cuts short
  let nudge = null;
  const pause = (ms) => new Promise((r) => { const t = setTimeout(() => { nudge = null; r(); }, ms); nudge = () => { clearTimeout(t); nudge = null; r(); }; });
  const kick = () => { if (nudge) nudge(); };
  const backoff = (n) => Math.min(12000, 2500 * 2 ** Math.min(n, 3));

  /** If the service worker never answers, it is a stale or stuck one: remove it and start clean, once. */
  const resetWorker = async () => {
    try { if (sessionStorage.getItem('hub.live.swfix')) return; sessionStorage.setItem('hub.live.swfix', '1'); } catch { return; }
    try { const r = await navigator.serviceWorker.getRegistration('./'); if (r) await r.unregister(); } catch { /* reload anyway */ }
    location.reload();
  };

  /** The reader, once there is one. Keeps trying until it has it; only a reason that waiting cannot fix throws. */
  let readying = null;
  const ready = () => readying || (readying = (async () => {
    for (let n = 0, stuck = 0; ; n++) {
      try { const e = await start(); setConn('ok'); return e; } catch (err) {
        if (FATAL[err.why]) { setConn('stuck', err.why); readying = null; throw err; }
        setConn('retrying', err.why);
        if (err.why === 'worker' && ++stuck === 2) await resetWorker();
        await pause(backoff(n));
      }
    }
  })());

  /** After a start: does the feed still answer? If not, find an address that does and move to it. One check at a time. */
  let checking = null;
  const check = () => checking || (checking = (async () => {
    if (!E) return;
    // on the backup: back home the moment a home address answers again (the backup's data is capped)
    if (BACKUP && feed === BACKUP) {
      try {
        const u = await findHome();
        E.transport = await connect(u); E.controller.setTransport(E.transport); feed = u;
        return setConn('ok');
      } catch { /* home still away: stay on the backup while it answers */ }
    }
    if (await answers(feed, 6000).then(() => true, () => false)) return setConn('ok');
    setConn('retrying', 'feed');
    for (let n = 0; ; n++) {
      try {
        const u = await findFeed();
        E.transport = await connect(u); E.controller.setTransport(E.transport); feed = u;
        return setConn('ok');
      } catch (err) { setConn('retrying', err instanceof Stop ? err.why : 'feed'); await pause(backoff(n)); }
    }
  })().finally(() => { checking = null; }));
  setInterval(() => { if (E && !document.hidden) check(); }, 30000);
  addEventListener('online', () => { kick(); check(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { kick(); check(); } });
  for (const b of [$('button', notice), curtainRetry]) b.addEventListener('click', () => { kick(); check(); });

  /**
   * A page would not load. Usually that is the site (a typo, a site that is down); sometimes it is our own
   * connection. So: if the feed no longer answers, wait for it and load the page again by itself; if it
   * does, try once more on a fresh connection before believing the site is at fault.
   * Returns the page the tab shows meanwhile.
   */
  const onFail = async (t, url, err) => {
    const alive = await answers(feed, 5000).then(() => true, () => false);
    if (!alive) { t.again = url; check(); return WAITING; }
    if (t.retried !== url) {
      t.retried = url; t.again = url;
      connect(feed).then((tr) => { E.transport = tr; E.controller.setTransport(tr); }, () => {}).then(() => retry(t));
      return WAITING;
    }
    return errorPage(url, err);
  };
  const retry = (t) => {
    const url = t.again;
    if (!url) return;
    // (a moment later: our own "reconnecting" page should have finished arriving before the real one is asked for)
    setTimeout(() => {
      if (t.again !== url) return;
      t.again = '';
      if (!t.view || !tabs.includes(t)) return;
      // the load we asked for, or a link the page followed by itself (which earns its own Back entry when it lands)
      t.pending = t.hist[t.hi].url === url; t.touched = !t.pending;
      setLoading(t, true);
      t.frame.go(url);
    }, 450);
  };
  const PAGE_CSS = 'html{background:#faf8f5;color:#1c1a17;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif}body{margin:0}';
  const WAITING = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="color-scheme" content="dark"><title>Reconnecting</title><style>${PAGE_CSS}body{min-height:100vh;display:grid;place-items:center;color:#a19fa3}</style><p>Reconnecting…</p></html>`;

  /** The page a tab shows when its address could not be loaded. Runs as a plain page inside the tab. */
  const errorPage = (url, err) => {
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const h = host(url) || 'This site';
    const detail = String((err && err.message) || err || '').slice(0, 160);
    return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Can’t reach ${esc(h)}</title>
<style>${PAGE_CSS}main{width:min(460px,100% - 48px);margin:0 auto;padding:20vh 0 48px}svg{width:40px;height:40px;margin:0 0 20px -2px;fill:none;stroke:#8a888c;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
h1{margin:0 0 8px;font-size:26px;line-height:1.2;font-weight:600;letter-spacing:-.01em}p{margin:0 0 28px;color:#5d5850}b{color:#1c1a17;font-weight:600}button{height:40px;padding:0 20px;border:0;border-radius:20px;background:#1c1a17;color:#faf8f5;font:600 15px system-ui,sans-serif;cursor:pointer;transition:transform .12s}
button:hover{background:#ff4a2b}button:active{transform:scale(.97)}code{display:block;margin-top:36px;color:#7d7b80;font:12px/1.5 ui-monospace,Menlo,monospace;overflow-wrap:anywhere}</style>
<main hidden><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18M4.5 4.5l15 15"/></svg><h1>This site can’t be reached</h1><p><b>${esc(h)}</b> didn’t answer. Check the address for typos, or try again in a moment.</p><button onclick="location.reload()">Try again</button>${detail ? `<code>${esc(detail)}</code>` : ''}</main>
<script>if(parent!==self)document.querySelector("main").hidden=false</script></html>`;
  };

  // ---- favicons (fetched over the feed like everything else, then kept) ----
  const favs = store.get('fav', {});
  const favWait = new Map();
  const blobUrl = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(blob); });
  const favicon = (h) => {
    if (!h) return Promise.resolve(null);
    if (h in favs) return Promise.resolve(favs[h]);
    if (favWait.has(h)) return favWait.get(h);
    const p = (async () => {
      const e = await ready();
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
    }, () => undefined).finally(() => favWait.delete(h));   // (undefined = could not ask: do not remember that as "has none")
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

  // ============================================================================================
  // Tabs
  // ============================================================================================
  let tabs = [];
  let active = null, seq = 0;

  const saveSession = () => store.set('session', { urls: tabs.map((t) => t.url), on: tabs.indexOf(active) });

  const newTab = (url = '', { on = true, lazy = false, after = null, quiet = false } = {}) => {
    const t = {
      id: ++seq, url: '', title: '', loading: false, view: null, frame: null, hist: [{ url: '', y: 0 }], hi: 0,
      pending: false,   // the next address the page reports is the load we asked for
      touched: false,   // someone has clicked or typed in the page since it arrived
      blank: false,     // nothing of the page is on screen yet: the curtain covers the tab
      again: '',        // an address to load again once the connection is back
      retried: '',      // the address already given its one automatic second try
      lazy: false, p: 0, lost: 0, loadT: 0, doneT: 0, note: null, letCheck: false,
    };
    t.el = el('div', 'tab' + (quiet ? '' : ' in')); t.el.setAttribute('role', 'tab'); t.el.tabIndex = 0;
    t.fav = el('span', 'fav'); t.tt = el('span', 'tt', 'New tab');
    const x = el('button', 'x'); x.innerHTML = ICON.x; x.title = 'Close tab (Alt+W)'; x.setAttribute('aria-label', 'Close tab');
    t.el.append(t.fav, t.tt, x);
    t.el.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    t.el.addEventListener('click', (e) => { if (e.target.closest('.x')) closeTab(t); else activate(t); });
    t.el.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(t); });
    t.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); activate(t); } });
    t.el.addEventListener('animationend', () => t.el.classList.remove('in'));
    const at = after ? tabs.indexOf(after) + 1 : tabs.length;
    tabs.splice(at, 0, t);
    tabsEl.insertBefore(t.el, tabsEl.children[at] || null);
    setFav(t.fav, '');
    if (url) {
      t.url = url; t.hist = [{ url, y: 0 }]; t.lazy = true; t.blank = true;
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
    dropView(t); tabs.splice(i, 1); clearTimeout(t.loadT); clearTimeout(t.doneT);
    // the tab folds away; whatever else happens does not wait for it
    t.el.classList.remove('in', 'on'); t.el.style.flexBasis = t.el.offsetWidth + 'px'; t.el.classList.add('out');
    requestAnimationFrame(() => requestAnimationFrame(() => { t.el.style.flexBasis = '0px'; }));
    setTimeout(() => t.el.remove(), 180);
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
    saveSession();
  };

  /** The curtain: over a tab that has an address but nothing to show yet, saying what it is waiting for. */
  function paintCurtain() {
    const t = active, show = !!t && !!t.url && t.blank;
    curtain.hidden = !show;
    if (!show) return;
    const bad = conn.state === 'retrying' || conn.state === 'stuck';
    curtain.dataset.state = conn.state;
    curtainText.textContent = bad ? WHY[conn.why] || WHY.start : conn.state === 'starting' ? 'Connecting…' : 'Loading ' + (host(t.url) || 'the page') + '…';
    curtainRetry.hidden = conn.state !== 'retrying';
  }

  /** Bring the chrome in line with the active tab. */
  const paint = () => {
    const t = active;
    if (!t) return;
    const onNtp = !t.url;
    ntp.classList.toggle('on', onNtp);
    for (const o of tabs) if (o.view) o.view.classList.toggle('on', o === t && !onNtp);
    if (document.activeElement !== address) address.value = onNtp ? '' : pretty(t.url);
    address.placeholder = 'Type a web address';
    omni.dataset.state = onNtp ? 'home' : t.url.startsWith('https:') ? 'secure' : 'open';
    backB.disabled = t.hi <= 0; fwdB.disabled = t.hi >= t.hist.length - 1; reloadB.disabled = onNtp;
    reloadB.classList.toggle('busy', t.loading);
    reloadB.title = t.loading ? 'Stop' : 'Reload (Alt+R)'; reloadB.setAttribute('aria-label', t.loading ? 'Stop' : 'Reload');
    starB.hidden = onNtp;
    const saved = !onNtp && shortcuts.some((s) => host(s.url) === host(t.url));
    starB.setAttribute('aria-pressed', String(saved));
    starB.title = saved ? 'Remove from your sites' : 'Add to your sites'; starB.setAttribute('aria-label', starB.title);
    document.title = onNtp ? 'Sports Hub Live' : t.title || host(t.url) || 'Sports Hub Live';
    // (not while the curtain is saying the connection is down: one "waiting" at a time)
    const moving = t.loading && !(t.blank && (conn.state === 'retrying' || conn.state === 'stuck'));
    progress.classList.toggle('on', moving);
    progress.style.setProperty('--p', String(moving ? t.p : 1));
    info.hidden = onNtp || t.note == null;
    paintCurtain();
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
    clearTimeout(t.loadT); clearTimeout(t.doneT);
    if (on) { if (!t.loading) t.p = 0.08; t.loadT = setTimeout(() => setLoading(t, false), 25000); }   // (a download never fires `load`)
    t.loading = on;
    t.el.classList.toggle('busy', on);
    if (t === active) paint();
  };
  setInterval(() => {
    for (const t of tabs) {
      if (t.loading) t.p += (0.92 - t.p) * 0.07;
      if (t.view && t.url && !t.blank && !t.again) { try { const d = t.view.contentDocument; if (d && d.readyState !== 'loading') setTitle(t, d.title); } catch { /* mid-navigation */ } }
    }
    if (active && active.loading) progress.style.setProperty('--p', String(active.p));
  }, 250);

  /** Put the address a tab already holds (t.hist[t.hi]) on screen. */
  const load = async (t) => {
    t.lazy = false;
    const url = t.hist[t.hi].url;
    t.url = url; t.again = ''; t.retried = '';
    if (!url) { dropView(t); t.blank = false; setLoading(t, false); setTitle(t, ''); t.tt.textContent = 'New tab'; setFav(t.fav, ''); paint(); saveSession(); return; }
    if (!t.view) t.blank = true;
    setFav(t.fav, url); setTitle(t, ''); setLoading(t, true); paint(); saveSession();
    let e;
    try { e = await ready(); } catch { setLoading(t, false); return; }   // (a reason waiting cannot fix: the curtain says which)
    if (!tabs.includes(t) || t.hist[t.hi].url !== url) return;
    if (!t.view) {
      const f = el('iframe', 'view');
      f.title = 'Web page';
      f.setAttribute('allow', 'autoplay; fullscreen; clipboard-read; clipboard-write; encrypted-media; picture-in-picture; gamepad');
      stage.insertBefore(f, curtain);
      t.view = f;
      t.frame = e.controller.createFrame(f, { plugins: [e.cache, new e.U.UrlWatcherPlugin((u) => onUrl(t, u)), new e.U.CatchEscapedLinksPlugin((u) => new URL('?go=' + encodeURIComponent(u.href), ROOT)), new e.ShellPlugin(t)] });
      f.addEventListener('load', () => onLoad(t));
    }
    t.pending = true; t.touched = false;
    setLoading(t, true);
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
    address.blur();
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
        t.note = q;
        t.hist[t.hi].url = STARTPAGE.replace('%s', encodeURIComponent(q));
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
    t.url = url; t.lost = 0; t.retried = '';
    setFav(t.fav, url);
    remember(url, '');
    if (t === active) paint();
    saveSession();
  };
  const onLoad = (t) => {
    if (!t.view) return;
    t.pending = false;
    if (t.again) return;   // the page showing is our own "reconnecting": the real one is still to come
    if (t.blank) { t.blank = false; paintCurtain(); }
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
        const url = realUrl(a.href);
        if (!/^https?:\/\//i.test(url)) return;
        e.preventDefault(); e.stopPropagation();
        newTab(url, { on: !(e.button === 1 || e.metaKey || e.ctrlKey), after: t });
      };
      w.addEventListener('click', open, true);
      w.addEventListener('auxclick', open, true);
      if (!ctx.isTopLevel) return;
      // the page has started to arrive: the curtain lifts as soon as there is something of it to see
      if (t.blank) setTimeout(() => { t.blank = false; paintCurtain(); }, 120);
      w.addEventListener('beforeunload', () => { keepScroll(t); setLoading(t, true); });
      // Usable is what counts: a page is "loaded" a few seconds after it can be read, even if an ad or a
      // tracker somewhere on it never finishes (which would otherwise leave the tab spinning for good).
      w.addEventListener('DOMContentLoaded', () => { t.p = Math.max(t.p, 0.8); clearTimeout(t.doneT); t.doneT = setTimeout(() => { if (t.loading) setLoading(t, false); }, 6000); });
    } catch { /* a window we may not touch: it just has no shortcuts */ }
  };

  // the service worker lost track of this page for good: say hello again and retry the tab once
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || e.data.hubLive !== 'lost') return;
    const t = tabs.find((x) => x.view && x.view.contentWindow === e.source);
    if (!t || !E || t.lost++ > 1) return;
    try { E.controller.setupMessagePort(); } catch { /* retried below anyway */ }
    setTimeout(() => { if (t.view) { t.pending = true; t.frame.go(e.data.url || t.url); } }, 300);
  });

  // ============================================================================================
  // Toolbar
  // ============================================================================================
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
    t.note = null; t.letCheck = true;
    navigate(t, GOOGLE.replace('%s', encodeURIComponent(q)));
  });
  $('#info-x').addEventListener('click', () => { active.note = null; paint(); });
  starB.addEventListener('click', () => {
    const t = active, h = host(t.url);
    if (!h) return;
    const i = shortcuts.findIndex((s) => host(s.url) === h);
    if (i >= 0) { shortcuts.splice(i, 1); toast('Removed from your sites'); }
    else {
      if (shortcuts.length >= 24) return toast('Your sites are full. Remove one first.');
      // en.wikipedia.org -> Wikipedia, bbc.co.uk -> Bbc: the site's own name, not the page's title
      const parts = h.split('.'), at = parts.length > 2 && /^(co|com|org|net|gov|ac|edu)$/.test(parts[parts.length - 2]) ? parts.length - 3 : parts.length - 2;
      const name = parts[Math.max(0, at)] || h;
      shortcuts.push({ name: name[0].toUpperCase() + name.slice(1), url: new URL(t.url).origin + '/' }); toast('Added to your sites');
    }
    store.set('shortcuts', shortcuts); drawShortcuts(); paint();
  });

  address.addEventListener('focus', () => { if (active.url) address.value = active.url; address.select(); });
  address.addEventListener('blur', () => { closeSuggest(); paint(); });
  omni.addEventListener('submit', (e) => { e.preventDefault(); navigate(active, picked() || address.value); });

  // ---- suggestions under the address bar ----
  let sg = { input: null, rows: [], at: -1, typed: '', n: 0, timer: 0 };
  const picked = () => (sg.at >= 0 && sg.rows[sg.at] ? sg.rows[sg.at].go : '');
  function closeSuggest() { suggestEl.hidden = true; sg.rows = []; sg.at = -1; sg.n++; clearTimeout(sg.timer); }
  const remote = async (q, n) => {
    if (!E || conn.state !== 'ok') return [];
    try {
      const res = await within(E.transport.request(new URL(HINTS.replace('%s', encodeURIComponent(q))), 'GET', null, [['accept', 'application/json, */*'], ['user-agent', navigator.userAgent]], undefined), 4000, 'slow');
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
      if (row.kind === 'page') { const f = el('span', 'fav'); setFav(f, row.go); d.append(f); } else d.innerHTML = row.kind === 'go' ? ICON.globe : ICON.go;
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
    const lead = isAddress(q) ? { kind: 'go', text: pretty(asAddress(q)), note: 'Open', go: q } : { kind: 'words', text: q, note: 'DuckDuckGo', go: q };
    const ql = q.toLowerCase();
    const pages = history.filter((x) => x.u.toLowerCase().includes(ql) || (x.t || '').toLowerCase().includes(ql)).slice(0, 3)
      .map((x) => ({ kind: 'page', text: x.t || host(x.u), note: pretty(x.u), go: x.u }));
    sg.rows = [lead, ...pages];
    drawSuggest();
    sg.timer = setTimeout(async () => {
      const more = (await remote(q, n)).filter((s) => s.toLowerCase() !== ql).slice(0, 5).map((s) => ({ kind: 'words', text: s, go: s }));
      if (n !== sg.n || !more.length) return;
      sg.rows = [lead, ...pages, ...more];
      drawSuggest();
    }, 110);
  };
  for (const input of [address]) {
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

  // ============================================================================================
  // Start page
  // ============================================================================================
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

  // ============================================================================================
  // Menu
  // ============================================================================================
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; menuB.setAttribute('aria-expanded', 'false'); }
  menuB.addEventListener('click', () => { menu.hidden = !menu.hidden; menuB.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) $('button', menu).focus({ focusVisible: false }); });
  addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target) && !menuB.contains(e.target)) closeMenu(); });
  menu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeMenu(); menuB.focus(); } });
  // it also closes when Escape is pressed anywhere, or when focus moves on to something else
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });
  addEventListener('focusin', (e) => { if (!menu.hidden && !menu.contains(e.target) && !menuB.contains(e.target)) closeMenu(); });
  menu.addEventListener('click', async (e) => {
    const act = e.target.closest('[data-act]');
    if (!act) return;
    closeMenu();
    if (act.dataset.act === 'newtab') newTab();
    else if (act.dataset.act === 'fullscreen') {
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

  // for the console and the test tools, on a dev machine only
  if (LOCAL) window.__live = { get E() { return E; }, get tabs() { return tabs; }, get conn() { return conn; }, get feed() { return feed; }, set feed(u) { feed = u; }, ready, check };

  // ============================================================================================
  // The front page: the day's stories and scores (the same file Sports Hub's home page reads)
  // ============================================================================================
  const NEWS = ['https://raw.githubusercontent.com/reidwcoleman/ApexGP/news-data/latest.json', '../news/latest.json'];
  const SPORTS = [['top', 'Top'], ['football', 'Football'], ['nfl', 'NFL'], ['nba', 'NBA'], ['nhl', 'NHL'], ['college', 'College'], ['mlb', 'MLB'], ['f1', 'F1'], ['tennis', 'Tennis'], ['golf', 'Golf'], ['more', 'More']];
  const TINT = { football: '#1f9d55', nfl: '#2a5bd7', nba: '#e8641b', nhl: '#0e8a9a', college: '#a1368f', mlb: '#c8302f', f1: '#d81f26', tennis: '#7f9f12', golf: '#2e8b57', more: '#7a5af5' };
  const sportName = (id) => (SPORTS.find((x) => x[0] === id) || [id, 'Sport'])[1];
  let news = null, sec = store.get('sec', 'top');
  const ago = (ms) => {
    const m = Math.max(1, Math.round((Date.now() - ms) / 60000));
    return m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago';
  };
  const loadNews = async () => {
    for (const u of NEWS) {
      try {
        const r = await fetch(u + '?v=' + Math.floor(Date.now() / 300e3), { cache: 'no-store' });
        if (!r.ok) continue;
        const d = await r.json();
        if (d && Array.isArray(d.stories) && d.stories.length) return d;
      } catch { /* the next copy */ }
    }
    return null;
  };
  /** A story or a game opens in this tab (in a new one with Ctrl / Cmd). */
  const openFrom = (e, url) => { e.preventDefault(); if (e.metaKey || e.ctrlKey) newTab(url, { on: false, after: active }); else navigate(active, url); };
  const pic = (src) => {
    const p = el('span', 'pic');
    if (src) {
      const img = el('img'); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
      img.onerror = () => img.remove(); img.src = src; p.append(img);
    }
    return p;
  };
  /** One story: 'hero' (the lead), 'row' (beside it) or 'tile' (the grid below). */
  const story = (st, kind) => {
    const a = el('a', 'st ' + kind); a.href = st.u;
    a.style.setProperty('--c', TINT[st.sec] || 'var(--accent)');
    const bd = el('span', 'bd'), kick = el('span', 'kick');
    kick.append(el('b', '', sportName(st.sec)), el('span', '', (st.src ? st.src + ' · ' : '') + ago(st.d)));
    bd.append(kick, el('span', 'hl', st.t));
    if (kind !== 'row' && st.s) bd.append(el('span', 'sm', st.s));
    a.append(pic(st.i), bd);
    a.addEventListener('click', (e) => openFrom(e, st.u));
    return a;
  };
  const team = (t) => {
    const row = el('span', 'tm' + (t.win ? ' w' : ''));
    const lg = el('span', 'lg'); if (t.logo) { const i = el('img'); i.alt = ''; i.loading = 'lazy'; i.referrerPolicy = 'no-referrer'; i.onerror = () => i.remove(); i.src = t.logo; lg.append(i); }
    row.append(lg, el('span', 'ab', t.abbr), el('span', 'pt', t.score || ''));
    return row;
  };
  function drawScores() {
    const box = $('#np-scores');
    const games = ((news && news.scores) || []).filter((g) => sec === 'top' || g.sec === sec)
      .sort((a, b) => (a.state === 'in' ? 0 : 1) - (b.state === 'in' ? 0 : 1) || Math.abs(a.when - Date.now()) - Math.abs(b.when - Date.now())).slice(0, 14);
    box.hidden = !games.length;
    box.replaceChildren(...games.map((g) => {
      const a = el('a', 'gm' + (g.state === 'in' ? ' live' : '')); a.href = g.link;
      const top = el('span', 'gh'); top.append(el('b', '', g.league), el('span', '', g.state === 'in' ? '● ' + g.detail : g.detail));
      a.append(top, team(g.away), team(g.home));
      a.addEventListener('click', (e) => openFrom(e, g.link));
      return a;
    }));
  }
  function drawSecs() {
    const have = new Set(((news && news.stories) || []).map((x) => x.sec));
    $('#np-secs').replaceChildren(...SPORTS.filter(([id]) => id === 'top' || !news || have.has(id)).map(([id, name]) => {
      const b = el('button', 'chip', name); b.type = 'button'; b.setAttribute('aria-pressed', String(id === sec));
      if (TINT[id]) b.style.setProperty('--c', TINT[id]);
      b.addEventListener('click', () => { sec = id; store.set('sec', id); drawNews(); ntp.scrollTo({ top: 0, behavior: 'smooth' }); });
      return b;
    }));
  }
  function drawNews() {
    $('#np-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
    drawSecs();
    const lead = $('#np-lead');
    if (!news) {
      // (a quiet outline of the page while the stories arrive)
      lead.replaceChildren(el('div', 'st hero ghost'), el('div', 'np-rows ghost'));
      return;
    }
    $('#np-upd').textContent = news.updated ? 'Updated ' + ago(news.updated) : '';
    if (!news.stories.some((x) => sec === 'top' || x.sec === sec)) sec = 'top';
    // the top of the page: each newsroom's own leading stories first, newest first; a sport: newest first
    const rank = (x) => (sec === 'top' && x.r > 2 ? 1 : 0);
    const list = news.stories.filter((x) => sec === 'top' || x.sec === sec).sort((a, b) => rank(a) - rank(b) || b.d - a.d);
    const [hero, ...rest] = list;
    const rows = el('div', 'np-rows');
    rows.append(...rest.slice(0, 4).map((x) => story(x, 'row')));
    lead.replaceChildren(story(hero, 'hero'), rows);
    const more = rest.slice(4, 40);
    $('#np-more-sec').hidden = !more.length;
    $('#np-more-h').textContent = sec === 'top' ? 'More stories' : 'More ' + sportName(sec);
    $('#np-more').replaceChildren(...more.map((x) => story(x, 'tile')));
    drawScores();
  }
  loadNews().then((d) => { news = d; drawNews(); });
  // fresh stories every ten minutes, drawn while the front page is not being looked at
  setInterval(() => loadNews().then((d) => { if (d) { news = d; if (!active || active.url) drawNews(); } }), 10 * 60e3);

  // ---- go ----
  drawShortcuts(); drawRecent(); drawNews();
  const was = store.get('session', null), goto = qs.get('go');
  if (was && Array.isArray(was.urls) && was.urls.some(Boolean)) {
    was.urls.slice(0, 20).forEach((u) => newTab(typeof u === 'string' && /^https?:/.test(u) ? u : '', { on: false, lazy: true, quiet: true }));
    if (!goto) activate(tabs[Math.min(Math.max(0, was.on | 0), tabs.length - 1)]);
  }
  if (goto) {
    window.history.replaceState(null, '', location.pathname);
    newTab(resolve(goto), { quiet: !tabs.length });
  }
  if (!tabs.length) newTab('', { quiet: true });
  ready().catch(() => {});
})();
