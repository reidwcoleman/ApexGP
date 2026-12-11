import './style.css';

/**
 * Movies: full films that are free to show (tools/movies/build.mjs decides which, and checks the files), played from
 * the Internet Archive. The finder also knows every other film, through Wikipedia: those don't play here, it says
 * where they can be watched instead.
 */

interface Copy {
  src: string;
  s: number;
  h: number;
  r: number;
}
interface Film {
  id: string;
  title: string;
  year: number;
  shelf: string;
  by: string;
  cast: string[];
  mins: number;
  about: string;
  free: string;
  page: string;
  /** the film's own poster (else the picture is a still, and the title goes on it) */
  art: string | null;
  poster: boolean;
  copies: Copy[];
}

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="fill" d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h9v9M18 6 7 17"/></svg>';
const main = $('#main'), q = $<HTMLInputElement>('#q'), player = $('#player');
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const length = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);

// ---------- where you stopped ----------
const SAVE = 'movies.at';
type Marks = Record<string, { t: number; of: number; on: number }>;
const marks = (): Marks => {
  try {
    return JSON.parse(localStorage.getItem(SAVE) ?? '{}');
  } catch {
    return {};
  }
};
function mark(id: string, t: number, of: number) {
  const m = marks();
  // (the first minute is a look, the last few are the credits)
  if (t < 60 || t > of - Math.max(45, of * 0.04)) delete m[id];
  else m[id] = { t: Math.round(t), of: Math.round(of), on: Date.now() };
  try {
    localStorage.setItem(SAVE, JSON.stringify(m));
  } catch {
    /* storage blocked: it just won't remember */
  }
}

// ---------- the page ----------
let films: Film[] = [];
const homeBox = document.createElement('div'), foundBox = document.createElement('div');
const cover = (f: Film) => (f.poster ? `<img src="movies/posters/${f.id}.webp" alt="" loading="lazy" decoding="async" width="400" height="600" />${f.art ? '' : `<b class="on">${esc(f.title)}</b>`}` : `<b>${esc(f.title)}</b>`);
function card(f: Film) {
  const m = marks()[f.id];
  return `<a class="card" href="#${f.id}" aria-label="Play ${esc(f.title)}, ${f.year}"><span class="face">${cover(f)}<span class="go">${PLAY}</span>${m ? `<i class="at"><i style="width:${(m.t / m.of) * 100}%"></i></i>` : ''}</span><h3>${esc(f.title)}</h3><p>${f.year} · ${length(f.mins)}</p></a>`;
}
const shelf = (name: string, list: Film[], note = '') => (list.length ? `<section><header><h2>${name}</h2>${note ? `<p>${note}</p>` : ''}</header><div class="row">${list.map(card).join('')}</div></section>` : '');

/** a different film at the top each day, from the ones most people have heard of */
const FRONT = ['Night of the Living Dead', 'Charade', 'Metropolis', 'Nosferatu', 'His Girl Friday', 'The General', 'Sintel', 'The Phantom of the Opera', 'Safety Last!', 'The Little Shop of Horrors'];
function home() {
  const m = marks();
  const going = films.filter((f) => m[f.id]).sort((a, b) => m[b.id].on - m[a.id].on);
  const picks = films.filter((f) => FRONT.includes(f.title) && f.poster);
  const top = going[0] ?? picks[Math.floor(Date.now() / 864e5) % picks.length] ?? films[0];
  const names = [...new Set(films.map((f) => f.shelf))];
  const zones = [
    `<section class="hero" style="--art:url(${new URL(`movies/posters/${top.id}.webp`, location.href).href})"><div class="in"><h1>${esc(top.title)}</h1><p class="line">${[top.year, length(top.mins), top.by].filter(Boolean).map((x) => esc(String(x))).join(' · ')}</p><p class="about">${esc(top.about)}</p><a class="play" href="#${top.id}">${PLAY}${m[top.id] ? 'Carry on' : 'Play'}</a></div><a class="poster" href="#${top.id}" tabindex="-1" aria-hidden="true">${cover(top)}</a></section>${shelf('Carry on watching', going.slice(0, 12))}`,
    ...names.map((n) => shelf(n, films.filter((f) => f.shelf === n))),
  ];
  // only the films are written again: the ad strips between them stay as they are
  if (!homeBox.firstChild) homeBox.innerHTML = zones.map((_, i) => `<div class="zone"></div>${AFTER.has(i) ? strip : ''}`).join('');
  homeBox.querySelectorAll('.zone').forEach((z, i) => (z.innerHTML = zones[i] ?? ''));
  main.replaceChildren(foundBox, homeBox);
  foundBox.hidden = true;
  homeBox.hidden = false;
  ads();
}

// ---------- ads (Google AdSense) ----------
// between the shelves only: never asked for while a film is open, and none over the film
const PUB = 'ca-pub-6480210605786899';
const strip = `<aside class="ad" aria-label="Advertisement"><ins class="adsbygoogle" data-ad-client="${PUB}" data-ad-slot="2887667887"${/^(localhost|127\.)/.test(location.hostname) ? ' data-adtest="on"' : ''}></ins></aside>`;
const AFTER = new Set([0, 2, 4]);
let asking = false;
function ads() {
  if (asking || location.hash.length > 1) return;
  asking = true;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + PUB;
  document.head.append(s);
  const list = ((window as unknown as { adsbygoogle: unknown[] }).adsbygoogle ||= []);
  homeBox.querySelectorAll('ins.adsbygoogle').forEach(() => list.push({}));
}

// ---------- the finder ----------
let asked = 0, wait = 0;
interface Page {
  title: string;
  index: number;
  description?: string;
  thumbnail?: { source: string };
}
function find() {
  const text = q.value.trim(), words = fold(text).split(' ').filter(Boolean);
  const n = ++asked;
  clearTimeout(wait);
  if (!words.length) {
    home();
    return;
  }
  const here = films.filter((f) => {
    const hay = ` ${fold([f.title, f.year, f.by, ...f.cast, f.shelf].join(' '))}`;
    return words.every((w) => hay.includes(' ' + w));
  });
  const free = here.length ? `<section><header><h2>Play now</h2></header><div class="grid">${here.map(card).join('')}</div></section>` : '';
  homeBox.hidden = true;
  foundBox.hidden = false;
  foundBox.innerHTML = `${free}<section id="else"><header><h2>${here.length ? 'Other movies' : 'Where to watch it'}</h2><p>These don’t play here. See who has them.</p></header><div class="list wait"><i></i><i></i><i></i></div></section>`;
  wait = window.setTimeout(async () => {
    let found: Page[] = [], ok = true;
    try {
      const r = await fetch('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', generator: 'search', gsrsearch: text + ' film', gsrlimit: '16', prop: 'description|pageimages', piprop: 'thumbnail', pithumbsize: '120', format: 'json', formatversion: '2', origin: '*' }));
      const pages: Page[] = (await r.json())?.query?.pages ?? [];
      // films ("2010 film by …"), not the people, soundtracks, series and lists around them
      found = pages.filter((p) => /^\W*(18|19|20)\d\d\b.*\bfilm\b(?!\s+(series|score|soundtrack|festival|award))/i.test(p.description ?? '') && !/^list of|soundtrack|\b(awards?|festival)\b/i.test(p.title)).sort((a, b) => a.index - b.index);
    } catch {
      ok = false;
    }
    if (n !== asked) return;
    const mine = new Set(films.map((f) => f.page));
    found = found.filter((p) => !mine.has(p.title)).slice(0, 8);
    const box = $('#else .list');
    box.classList.remove('wait');
    if (!found.length) {
      // whatever was typed can still be looked up
      box.innerHTML = `<p class="none">${ok ? `No film called “${esc(text)}” turned up.` : 'The film lookup isn’t answering.'} <a href="${justwatch(text)}" target="_blank" rel="noopener">Look for it on JustWatch</a></p>`;
      return;
    }
    box.innerHTML = found
      .map((p) => {
        const name = p.title.replace(/ \((?:\d{4} )?(?:[a-z]+ )*film\)$/i, '');
        const year = p.description!.match(/\b(18|19|20)\d\d\b/)![0];
        return `<article>${p.thumbnail ? `<img src="${esc(p.thumbnail.source)}" alt="" loading="lazy" />` : `<span class="no">${esc(name[0])}</span>`}<div><h3>${esc(name)}</h3><p>${esc(p.description!)}</p></div><nav><a class="where" href="${justwatch(name)}" target="_blank" rel="noopener" aria-label="Where to watch ${esc(name)}">Where to watch${OUT}</a><a href="https://tubitv.com/search/${encodeURIComponent(name)}" target="_blank" rel="noopener" aria-label="Look for ${esc(name)} on Tubi, free with ads">Tubi (free)</a><a href="https://www.youtube.com/results?search_query=${encodeURIComponent(`${name} ${year} trailer`)}" target="_blank" rel="noopener" aria-label="${esc(name)} trailer">Trailer</a></nav></article>`;
      })
      .join('');
  }, 320);
}
const justwatch = (name: string) => 'https://www.justwatch.com/us/search?q=' + encodeURIComponent(name);

// ---------- the player ----------
let stop: (() => void) | null = null;
function watch(f: Film) {
  stop?.();
  player.hidden = false;
  document.body.classList.add('watching');
  player.innerHTML = `<video controls autoplay playsinline preload="auto"></video><div class="top"><button type="button" class="back" aria-label="Back to movies"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button><div><h2>${esc(f.title)}</h2><p>${f.year} · ${esc(f.free)}</p></div></div><p class="say" role="status"><i></i><span>Starting the film</span></p>`;
  const v = $<HTMLVideoElement>('video', player), say = $('.say', player), top = $('.top', player);
  const tell = (text: string, busy = true) => {
    say.hidden = !text;
    say.classList.toggle('busy', busy);
    $('span', say).innerHTML = text;
  };
  let k = 0, at = marks()[f.id]?.t ?? 0, saved = 0, slow = 0, quiet = 0, switched = false;
  const url = (c: Copy) => 'https://archive.org/download/' + c.src.split('/').map(encodeURIComponent).join('/');
  const load = () => {
    tell(switched ? 'Trying another copy' : 'Starting the film');
    v.src = url(f.copies[k]);
    clearTimeout(slow);
    // the Archive sometimes sits on a file for a minute: the spare copy gets its turn, then patience
    slow = window.setTimeout(() => {
      if (v.readyState > 0) return;
      if (f.copies.length > 1 && !switched) {
        switched = true;
        k = (k + 1) % f.copies.length;
        return load();
      }
      tell('Still loading. The Internet Archive can take a little while.');
      slow = window.setTimeout(() => v.readyState < 1 && fail(), 60000);
    }, 12000);
  };
  const fail = () => {
    clearTimeout(slow);
    tell('This film won’t load right now. Check the connection, or that archive.org isn’t blocked here. <button type="button">Try again</button>', false);
    $('button', say).onclick = () => ((k = 0), (switched = false), load(), void v.play().catch(() => undefined));
  };
  const next = () => {
    if (v.currentTime > 5) at = v.currentTime;
    if (f.copies.length > 1 && !switched) {
      switched = true;
      k = (k + 1) % f.copies.length;
      return load();
    }
    fail();
  };
  v.onloadedmetadata = () => {
    if (at > 0 && at < v.duration - 5) v.currentTime = at;
  };
  v.onplaying = v.oncanplay = () => {
    clearTimeout(slow);
    tell('');
  };
  v.onwaiting = () => tell('Loading');
  v.onerror = next;
  v.ontimeupdate = () => {
    if (Math.abs(v.currentTime - saved) > 5) mark(f.id, (saved = v.currentTime), v.duration || f.mins * 60);
  };
  // the title leaves with the browser's own controls
  const awake = () => {
    top.classList.remove('off');
    clearTimeout(quiet);
    quiet = window.setTimeout(() => !v.paused && top.classList.add('off'), 2600);
  };
  player.onpointermove = v.onplay = awake;
  v.onpause = () => top.classList.remove('off');
  const leave = () => {
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    route();
  };
  $('.back', player).onclick = leave;
  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const own = document.activeElement === v; // (the browser's player has its own keys when it has the focus)
    if (e.key === 'Escape' && !document.fullscreenElement) leave();
    else if (e.key === 'f') document.fullscreenElement ? void document.exitFullscreen() : void v.requestFullscreen?.().catch(() => undefined);
    else if (e.key === 'm') v.muted = !v.muted;
    else if (!own && e.key === ' ' && !(document.activeElement instanceof HTMLButtonElement)) v.paused ? void v.play() : v.pause();
    else if (!own && e.key === 'ArrowRight') v.currentTime += 10;
    else if (!own && e.key === 'ArrowLeft') v.currentTime -= 10;
    else return;
    e.preventDefault();
    awake();
  };
  addEventListener('keydown', keys);
  stop = () => {
    stop = null;
    if (v.currentTime) mark(f.id, v.currentTime, v.duration || f.mins * 60);
    clearTimeout(slow);
    clearTimeout(quiet);
    removeEventListener('keydown', keys);
    v.onerror = v.ontimeupdate = null; // (emptying the player reports 0:00, which would wipe the place just saved)
    v.pause();
    v.removeAttribute('src');
    v.load();
    player.innerHTML = '';
  };
  load();
  v.play().catch(() => undefined); // (a browser that wants a click first shows its own play button)
  awake();
  $<HTMLElement>('.back', player).focus({ preventScroll: true });
  document.title = f.title;
}

function route() {
  const f = films.find((x) => x.id === decodeURIComponent(location.hash.slice(1)));
  if (f) return watch(f);
  const was = !!stop;
  stop?.();
  player.hidden = true;
  document.body.classList.remove('watching');
  document.title = 'Movies';
  if (!q.value.trim() && (was || !asking)) {
    const y = scrollY;
    home();
    scrollTo(0, y);
  }
}

async function start() {
  main.innerHTML = '<div class="first" aria-hidden="true"></div>';
  try {
    films = (await (await fetch('movies/films.json')).json()).films;
  } catch {
    main.innerHTML = '<p class="none">The movies didn’t load. <a href="">Try again</a></p>';
    return;
  }
  home();
  route();
  addEventListener('hashchange', route);
  q.addEventListener('input', find);
  q.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      q.value = '';
      find();
      q.blur();
    }
    if (e.key === 'Enter') $<HTMLElement>('div:not([hidden]) .card', main)?.click();
  });
  addEventListener('keydown', (e) => {
    if (e.key === '/' && !stop && document.activeElement !== q) {
      e.preventDefault();
      q.focus();
    }
  });
  addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 8), { passive: true });
  addEventListener('pagehide', () => {
    const v = $<HTMLVideoElement>('#player video');
    const f = films.find((x) => x.id === location.hash.slice(1));
    if (v && f && v.currentTime) mark(f.id, v.currentTime, v.duration || f.mins * 60);
  });
}
void start();
