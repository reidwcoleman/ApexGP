/**
 * The opening ad: one full-screen ad each time Sports Hub is opened, and each time the 3 key opens its
 * tab, with a button that comes on after five seconds. The ads are our own apps, and everything they need
 * is part of this site (public/apps): no ad network is asked, so there is nothing for a blocker to stop.
 *
 * Google's ads can't be used for this (their rules forbid making anyone watch one, or covering one up), so
 * the Google strips wait until this has closed: see `opening` in main.ts and the picker's ads in play.html.
 */

interface App {
  id: string; // the pictures' name in public/apps
  store: string;
  name: string;
  line: string;
  sub: string;
  bg: string;
  ink: string;
  acc: string;
  on: string; // the ink on the accent
}

const APPS: App[] = [
  { id: 'creamy', store: 'https://apps.apple.com/app/id6764468942', name: 'Creamy Blocks', line: 'Drop. Match. Pop.', sub: 'A calm 10×10 block puzzle with 15 themes. No timers, free on iPhone.', bg: '#ffe3cc', ink: '#43231a', acc: '#c93f46', on: '#ffffff' },
  { id: 'housemoney', store: 'https://apps.apple.com/app/id6814305922', name: 'House Money', line: 'Guess what real homes cost.', sub: 'Tour homes that are for sale right now, call the price and build an empire with game cash. Free on iPhone.', bg: '#0f3a2d', ink: '#f5f8ee', acc: '#c9f542', on: '#12291f' },
  { id: 'miler', store: 'https://apps.apple.com/app/id6814625650', name: 'Miler', line: 'Run it and it’s yours.', sub: 'Every street you run becomes your territory, and six rivals want it back. Free on iPhone.', bg: '#101a17', ink: '#f4f1e8', acc: '#f3b03c', on: '#231703' },
];

const SECONDS = 5;

const CSS = `
@font-face { font-family: "Hub Opening"; font-weight: 300 800; font-display: swap; src: url("%BASE%fonts/pk-ui.woff2") format("woff2"); }
#hub-opening { position: fixed; inset: 0; z-index: 2147483647; display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); align-items: center; overflow: hidden; background: var(--bg); color: var(--ink); font: 500 17px/1.5 "Hub Opening", Inter, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; text-align: left; }
#hub-opening.out { opacity: 0; transition: opacity 0.22s ease-in; }
#hub-opening * { box-sizing: border-box; }
#hub-opening .tag { position: absolute; left: clamp(20px, 5vw, 80px); top: 28px; font-size: 13px; font-weight: 600; opacity: 0.8; }
#hub-opening .tag b { display: inline-block; margin-right: 8px; padding: 2px 7px; border: 1px solid currentColor; border-radius: 5px; font-weight: 700; }
#hub-opening .go { position: absolute; right: clamp(20px, 4vw, 48px); top: 20px; min-width: 148px; height: 46px; padding: 0 22px; border: 0; border-radius: 999px; background: color-mix(in srgb, var(--ink) 16%, var(--bg)); color: var(--ink); font: inherit; font-size: 15px; font-weight: 700; font-variant-numeric: tabular-nums; cursor: default; overflow: hidden; z-index: 5; }
#hub-opening .go i { position: absolute; inset: 0; background: color-mix(in srgb, var(--ink) 16%, transparent); transform: scaleX(var(--done, 0)); transform-origin: 0 50%; transition: transform 0.25s linear; }
#hub-opening .go span { position: relative; }
#hub-opening .go.ready { background: var(--ink); color: var(--bg); cursor: pointer; }
#hub-opening .go.ready i { display: none; }
#hub-opening .go:focus-visible, #hub-opening a:focus-visible { outline: 3px solid var(--acc); outline-offset: 3px; }
#hub-opening .say { padding: 84px 0 40px clamp(20px, 5vw, 80px); }
#hub-opening .app { display: flex; align-items: center; gap: 14px; font-size: 20px; font-weight: 700; }
#hub-opening .app img { width: 60px; height: 60px; border-radius: 14px; }
#hub-opening .line { margin: 24px 0 14px; max-width: 11em; font-size: clamp(38px, 5.2vw, 76px); font-weight: 800; line-height: 1.02; letter-spacing: -0.035em; text-wrap: balance; }
#hub-opening .sub { margin: 0; max-width: 30em; font-size: clamp(16px, 1.35vw, 19px); opacity: 0.86; }
#hub-opening .get { display: flex; align-items: center; gap: 20px; margin-top: 30px; }
#hub-opening .get img { width: 116px; height: 116px; border-radius: 12px; }
#hub-opening .get p { margin: 0 0 10px; font-size: 15px; opacity: 0.86; }
#hub-opening .get a { display: inline-block; padding: 12px 20px; border-radius: 999px; background: var(--acc); color: var(--on); font-size: 15px; font-weight: 700; text-decoration: none; }
#hub-opening .deck { position: relative; height: min(84vh, 860px); margin-top: 48px; }
#hub-opening .deck img { position: absolute; left: 50%; top: 0; height: 100%; width: auto; aspect-ratio: 520 / 1124; margin-left: calc(min(84vh, 860px) * -0.2313); border-radius: 30px; box-shadow: 0 18px 44px rgba(0, 0, 0, 0.28); transition: transform 0.65s cubic-bezier(0.2, 0.8, 0.2, 1); }
#hub-opening .deck .p0 { z-index: 3; }
#hub-opening .deck .p1 { z-index: 2; transform: translateX(44%) rotate(5deg) scale(0.86); }
#hub-opening .deck .p2 { z-index: 1; transform: translateX(-44%) rotate(-5deg) scale(0.86); }
@media (max-width: 1000px) { #hub-opening .deck .p1 { transform: translateX(22%) rotate(5deg) scale(0.86); } #hub-opening .deck .p2 { transform: translateX(-22%) rotate(-5deg) scale(0.86); } }
@media (max-height: 640px) and (min-width: 721px) { #hub-opening .line { margin: 14px 0 8px; font-size: clamp(30px, 4.2vw, 52px); } #hub-opening .get { margin-top: 18px; } #hub-opening .get img { width: 96px; height: 96px; } }
@media (max-width: 720px) {
  #hub-opening { grid-template-columns: 1fr; grid-template-rows: auto 1fr; align-items: start; }
  #hub-opening .tag span { display: none; }
  #hub-opening .say { padding: 88px 20px 0; }
  #hub-opening .line { margin: 16px 0 8px; }
  #hub-opening .get { margin-top: 18px; }
  #hub-opening .get img, #hub-opening .get p { display: none; }
  #hub-opening .deck { height: 84vh; margin-top: 28px; }
  #hub-opening .deck img { height: auto; width: 60vw; margin-left: -30vw; border-radius: 22px; }
}
@media (prefers-reduced-motion: reduce) { #hub-opening .deck img, #hub-opening .go i { transition: none; } }
`;

/**
 * What runs in the page that shows the ad. It is handed over as text, so that it belongs to that page: the
 * tab the 3 key opens must still count down after the front page is closed. So: nothing from outside.
 */
function run(o: { css: string; html: string; style: string; secs: number }) {
  const inert = [...document.body.children].filter((e) => !(e as HTMLElement).inert) as HTMLElement[];
  const css = document.createElement('style');
  css.textContent = o.css;
  document.head.appendChild(css);
  const el = document.createElement('div');
  el.id = 'hub-opening';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', 'Advertisement');
  el.style.cssText = o.style;
  el.innerHTML = o.html;
  document.body.appendChild(el);
  // (what's underneath loads, but can't take a key or a click yet)
  for (const e of inert) e.inert = true;
  const over = document.documentElement.style.overflow;
  document.documentElement.style.overflow = 'hidden';

  const go = el.querySelector<HTMLButtonElement>('.go')!;
  const word = go.querySelector('span')!;
  const deck = [...el.querySelectorAll<HTMLImageElement>('.deck img')];
  let shown = 0; // seconds it has really been on screen
  let turn = 0;
  const tick = setInterval(() => {
    if (document.hidden) return;
    shown += 0.25;
    if (shown % 1.75 === 0) {
      turn++;
      deck.forEach((d, k) => (d.className = 'p' + ((k - (turn % 3) + 3) % 3)));
    }
    if (go.classList.contains('ready')) return;
    go.style.setProperty('--done', String(Math.min(1, shown / o.secs)));
    const left = Math.ceil(o.secs - shown);
    if (left > 0) word.textContent = 'Continue in ' + left;
    else {
      word.textContent = 'Continue';
      go.classList.add('ready');
      go.removeAttribute('aria-disabled');
      go.focus({ preventScroll: true });
    }
  }, 250);
  go.addEventListener('click', () => {
    if (!go.classList.contains('ready') || el.classList.contains('out')) return;
    clearInterval(tick);
    el.classList.add('out');
    for (const e of inert) e.inert = false;
    document.documentElement.style.overflow = over;
    setTimeout(() => {
      el.remove();
      css.remove();
      document.querySelector<HTMLElement>('iframe#hub-f, body > iframe')?.focus();
      document.dispatchEvent(new Event('hub-opened'));
    }, 230);
  });
}

/** show the next ad over `d`; its document gets a `hub-opened` event once the ad is closed.
 * `site` is the way from this page to the site's root */
export function showOpening(d: Document, site = './') {
  let n = Math.floor(Math.random() * APPS.length);
  try {
    n = (Number(localStorage.getItem('hub.opening') ?? n - 1) + 1) % APPS.length || 0;
    localStorage.setItem('hub.opening', String(n));
  } catch {
    /* no storage: any of them */
  }
  const a = APPS[n];
  const base = new URL(site, location.href).href;
  const pic = (f: string) => `${base}apps/${a.id}-${f}`;
  const html = `<p class="tag"><b>Ad</b><span>From the makers of Sports Hub</span></p>
    <button class="go" type="button" aria-disabled="true"><i></i><span>Continue in ${SECONDS}</span></button>
    <div class="say">
      <div class="app"><img src="${pic('icon.webp')}" alt="" />${a.name}</div>
      <h2 class="line">${a.line}</h2>
      <p class="sub">${a.sub}</p>
      <div class="get"><img src="${pic('qr.svg')}" alt="QR code for ${a.name} on the App Store" /><div><p>Scan with an iPhone, or</p><a href="${a.store}" target="_blank" rel="noopener">See it on the App Store</a></div></div>
    </div>
    <div class="deck" aria-hidden="true">${[1, 2, 3].map((k) => `<img class="p${k - 1}" src="${pic(`${k}.webp`)}" alt="" />`).join('')}</div>`;
  const s = d.createElement('script');
  s.textContent = `(${run})(${JSON.stringify({ css: CSS.replace('%BASE%', base), html, style: `--bg:${a.bg};--ink:${a.ink};--acc:${a.acc};--on:${a.on}`, secs: SECONDS }).replace(/</g, '\\u003c')})`;
  d.body.appendChild(s);
  s.remove();
}

/** is an ad up on this page? */
export const isOpening = () => !!document.querySelector('#hub-opening');
