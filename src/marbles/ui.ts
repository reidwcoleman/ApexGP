import { POOL } from './courses.ts';
import { HATS, HAT_NAME, PALETTE, PATS, PAT_NAME, sameOutfit, type Hat, type Outfit, type Pat } from './bean.ts';
import type { Thumbs } from './locker.ts';
import { inviteLink } from '../core/invite';
/** The show's screens and HUD (DOM over the canvas). */

const h = (tag: string, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const css = (n: number) => '#' + n.toString(16).padStart(6, '0');
export const ordinal = (n: number) => {
  const s = ['th', 'st', 'nd', 'rd'], v = n % 100;
  return s[(v - 20) % 10] || s[v] || s[0];
};

export interface Row {
  name: string;
  color: number;
  state: 'q' | 'out' | 'win' | 'live';
  me: boolean;
  /** a bot's racing style */
  style?: string;
  note?: string;
}

export class UI {
  private menuEl: HTMLElement;
  private cardEl: HTMLElement;
  private countEl: HTMLElement;
  private bannerEl: HTMLElement;
  private hudEl: HTMLElement;
  private resultsEl: HTMLElement;
  private pauseEl: HTMLElement;
  private lobbyEl: HTMLElement;
  private noteEl: HTMLElement;
  private noteT = 0;
  private tagsEl: HTMLElement;
  private tags = new Map<number, HTMLElement>();
  private progEl: HTMLElement;
  private dots = new Map<number, HTMLElement>();
  private bannerT = 0;
  touch: { x: number; y: number; jump: boolean; dash: boolean; grab: boolean; hold: boolean } | null = null;
  private touchEl: HTMLElement | null = null;

  constructor(private root: HTMLElement) {
    this.tagsEl = this.layer('mm-tags');
    this.hudEl = this.layer('mm-hud mm-hide');
    this.hudEl.innerHTML = `
      <div class="mm-pos"></div>
      <div class="top"><div class="mm-pill" data-k="title"></div><div class="mm-pill yel" data-k="status"></div><div class="mm-pill hot mm-hide" data-k="timer"></div></div>
      <div class="mm-spec mm-hide"></div>
      <div class="mm-prog"><div class="flag"></div></div>
      <div class="mm-dash"><span>DIVE</span></div>
      <div class="mm-keys"><b>WASD</b> run &nbsp; <b>LEFT CLICK</b> / <b>SPACE</b> jump &nbsp; <b>RIGHT CLICK</b> / <b>CTRL</b> dive &nbsp; <b>SHIFT</b> grab (hold) &nbsp; <b>G</b> cheer &nbsp; <b>MOUSE</b> camera &nbsp; <b>ESC</b> pause<br><b>JUMP then DIVE</b> is the fastest way to move &nbsp; <b>JUMP</b> out of a slide to keep your speed</div>`;
    this.progEl = this.hudEl.querySelector('.mm-prog') as HTMLElement;
    this.cardEl = this.layer('mm-card mm-hide');
    this.countEl = this.layer('mm-count mm-hide');
    this.bannerEl = this.layer('mm-banner mm-hide');
    this.menuEl = this.layer('mm-menu mm-hide');
    this.resultsEl = this.layer('mm-results mm-hide');
    this.pauseEl = this.layer('mm-pause mm-hide');
    this.lobbyEl = this.layer('mm-lobby mm-hide');
    this.noteEl = this.layer('mm-note mm-hide');
    // (the on-screen stick and buttons: only on a touch-only device, a phone or a tablet with no mouse
    // or trackpad; a real key pressed on one takes them away for good)
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) {
      this.touchControls();
      const kb = (e: KeyboardEvent) => {
        if (e.key.length !== 1 && !e.key.startsWith('Arrow') && e.key !== 'Shift' && e.key !== 'Control') return;
        this.touchEl?.remove();
        this.touchEl = null;
        this.touch = null;
        window.removeEventListener('keydown', kb);
      };
      window.addEventListener('keydown', kb);
    }
  }

  private layer(cls: string) {
    const e = h('div', 'mm-layer ' + cls);
    this.root.appendChild(e);
    return e;
  }

  // ------------------------------------------------------------------ menu
  menu(o: {
    design: string;
    kind: string;
    onPrev(): void;
    onNext(): void;
    onSkins(): void;
    onPlay(): void;
    onHost(): void;
    onJoin(code: string): void;
    name: string;
    onName(n: string): void;
    levels: { id: string; name: string; blurb: string }[];
    level: string;
    onLevel(id: string): void;
  }) {
    const m = this.menuEl;
    m.innerHTML = `
      <section class="mm-home">
        <a class="mm-back" href="./play.html"><span aria-hidden="true">&#8592;</span> All games</a>
        <div class="mm-title">Wobble<span>Mania</span></div>
        <p class="mm-tag">24 jelly beans. ${POOL.length} rounds to be dealt from. One crown.</p>
        <div class="mm-cta">
          <button class="mm-btn big" data-a="play">PLAY</button>
          <button class="mm-btn pink" data-a="host">PLAY WITH FRIENDS</button>
        </div>
        <div class="mm-join" role="group" aria-label="Join a party">
          <span class="mm-k">Got a code?</span>
          <input maxlength="4" placeholder="ABCD" spellcheck="false" autocomplete="off" aria-label="Party code">
          <button class="mm-btn alt" data-a="join">JOIN</button>
        </div>
        <div class="mm-prefs">
          <label class="mm-field"><span class="mm-k">Your name</span><input class="mm-name" maxlength="14" spellcheck="false" autocomplete="off" value="${esc(o.name)}" placeholder="Bean" aria-label="Your name"></label>
          <div class="mm-field">
            <span class="mm-k">Bots</span>
            <div class="mm-seg" role="radiogroup" aria-label="Bot difficulty">${o.levels.map((l) => `<button role="radio" data-l="${l.id}" class="${l.id}">${esc(l.name)}</button>`).join('')}</div>
          </div>
          <p class="mm-level-b"></p>
        </div>
        <details class="mm-howto">
          <summary>How to play</summary>
          <div class="mm-help">
            <b>WASD / Arrows</b><span>run</span>
            <b>Space / Left click</b><span>jump</span>
            <b>Ctrl / Right click</b><span>dive, and bowl the others over</span>
            <b>Shift / E (hold)</b><span>grab whoever is in front of you; dive to throw them</span>
            <b>G</b><span>cheer, for your friends to see</span>
            <b>? boxes</b><span>a power-up: ZOOM, SUPER JUMP or IRON BEAN</span>
            <b>Mouse</b><span>look around (click the game first) &nbsp;·&nbsp; <b>M</b> music</span>
          </div>
        </details>
      </section>
      <div class="mm-skinbar">
        <button class="mm-round" data-a="prev" aria-label="Previous skin">&#8249;</button>
        <button class="mm-skinbtn" data-a="skins" aria-label="Change your skin"><span class="mm-dname"></span><em>CHANGE SKIN</em></button>
        <button class="mm-round" data-a="next" aria-label="Next skin">&#8250;</button>
      </div>`;
    m.querySelector('[data-a=prev]')!.addEventListener('click', o.onPrev);
    m.querySelector('[data-a=next]')!.addEventListener('click', o.onNext);
    m.querySelector('[data-a=skins]')!.addEventListener('click', o.onSkins);
    m.querySelector('[data-a=play]')!.addEventListener('click', o.onPlay);
    m.querySelector('[data-a=host]')!.addEventListener('click', o.onHost);
    const code = m.querySelector('.mm-join input') as HTMLInputElement;
    const join = () => {
      const c = code.value.trim().toUpperCase();
      if (c.length === 4) o.onJoin(c);
      else {
        code.focus();
        this.note('Type the 4-letter party code first');
      }
    };
    m.querySelector('[data-a=join]')!.addEventListener('click', join);
    code.addEventListener('input', () => (code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, '')));
    code.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') join();
    });
    const name = m.querySelector('input.mm-name') as HTMLInputElement;
    name.addEventListener('keydown', (e) => e.stopPropagation());
    name.addEventListener('input', () => o.onName(name.value.trim()));
    const pick = (id: string) => {
      for (const b of m.querySelectorAll<HTMLButtonElement>('.mm-seg button')) b.setAttribute('aria-checked', String(b.dataset.l === id));
      const l = o.levels.find((x) => x.id === id);
      m.querySelector('.mm-level-b')!.textContent = l?.blurb ?? '';
    };
    for (const b of m.querySelectorAll<HTMLButtonElement>('.mm-seg button'))
      b.addEventListener('click', () => {
        pick(b.dataset.l!);
        o.onLevel(b.dataset.l!);
      });
    pick(o.level);
    this.design(o.design, o.kind);
    m.classList.remove('mm-hide');
    this.sync();
  }
  /** the skin picker sits under your bean: where its feet are on the screen (px) */
  skinAt(x: number, y: number) {
    const el = this.menuEl.querySelector('.mm-skinbar') as HTMLElement | null;
    if (!el) return;
    // (kept on the screen, clear of the menu column on the left)
    const w = el.offsetWidth || 300, H = window.innerHeight, W = window.innerWidth;
    const home = this.menuEl.querySelector('.mm-home') as HTMLElement | null;
    const minX = (home ? home.getBoundingClientRect().right : 0) + 12 + w / 2;
    const cx = Math.max(Math.min(minX, W - w / 2 - 12), Math.min(W - w / 2 - 12, x));
    const cy = Math.max(80, Math.min(H - (el.offsetHeight || 64) - 14, y + 10));
    el.style.transform = `translate(${(cx - w / 2).toFixed(0)}px, ${cy.toFixed(0)}px)`;
    el.classList.add('placed');
  }

  // ------------------------------------------------------------------ the skins locker
  /**
   * Skins: every ready-made outfit as a picture of the bean wearing it, and your own made from a
   * body colour, a pattern (and its colour), a hat (and its colour). Each pick is put on your bean
   * straight away (it's standing beside the panel, turning round so you can see it).
   */
  locker(o: { outfit: Outfit; presets: Outfit[]; thumbs: Thumbs; onChange(x: Outfit): void; onDone(): void }) {
    const el = this.lockerEl ?? (this.lockerEl = this.layer('mm-locker mm-hide'));
    let cur: Outfit = { ...o.outfit };
    let tab: 'outfits' | 'colours' | 'pattern' | 'hat' = 'outfits';
    const named = (x: Outfit) => {
      const p = o.presets.find((q) => sameOutfit(q, x));
      return p ? { ...x, name: p.name } : { ...x, name: 'My Bean' };
    };
    el.innerHTML = `<section class="panel" role="dialog" aria-label="Skins">
      <header><h2>Skins</h2><div class="cur"><b></b><small></small></div></header>
      <nav role="tablist">${(['outfits', 'colours', 'pattern', 'hat'] as const).map((t) => `<button role="tab" data-t="${t}">${{ outfits: 'Outfits', colours: 'Colours', pattern: 'Pattern', hat: 'Hat' }[t]}</button>`).join('')}</nav>
      <div class="body"></div>
      <footer><button class="mm-btn alt" data-a="shuffle">SHUFFLE</button><button class="mm-btn" data-a="done">DONE</button></footer>
    </section>`;
    const body = el.querySelector('.body') as HTMLElement;
    const label = () => {
      const n = named(cur);
      (el.querySelector('.cur b') as HTMLElement).textContent = n.name;
      (el.querySelector('.cur small') as HTMLElement).textContent = `${PAT_NAME[cur.pat]} · ${HAT_NAME[cur.hat]}`;
    };
    const put = (x: Outfit) => {
      cur = named(x);
      label();
      o.onChange(cur);
      draw(false);
    };
    // a picture tile: the bean drawn when it's ready (a coloured blob until then)
    const tile = (x: Outfit, text: string, on: boolean, data: string) => {
      const url = o.thumbs.get(x, (u) => {
        const img = body.querySelector(`[data-k="${CSS.escape(data)}"] img`) as HTMLImageElement | null;
        if (img) (img.src = u), img.classList.add('in');
      });
      return `<button class="tile${on ? ' on' : ''}" data-k="${esc(data)}" aria-pressed="${on}"><span class="pic" style="--c:${css(x.a)};--d:${css(x.b)}"><img alt=""${url ? ` src="${url}" class="in"` : ''}></span><span class="tn">${esc(text)}</span></button>`;
    };
    const dots = (k: 'a' | 'b' | 'h1', title: string) => {
      const v = cur[k] ?? (k === 'h1' ? 0xff4060 : 0xffffff);
      return `<div class="sw"><h3>${title}</h3><div class="dots" data-f="${k}">${PALETTE.map((c) => `<button class="dot${c === v ? ' on' : ''}" style="--c:${css(c)}" data-c="${c}" aria-label="${css(c)}" aria-pressed="${c === v}"></button>`).join('')}</div></div>`;
    };
    const draw = (scroll = true) => {
      for (const b of el.querySelectorAll<HTMLButtonElement>('nav button')) b.setAttribute('aria-selected', String(b.dataset.t === tab));
      const top = body.scrollTop;
      if (tab === 'outfits') {
        const mine = !o.presets.some((q) => sameOutfit(q, cur));
        body.innerHTML = `<div class="grid">${mine ? tile(cur, 'My Bean', true, 'mine') : ''}${o.presets.map((x, i) => tile(x, x.name, sameOutfit(x, cur), `p${i}`)).join('')}</div>`;
      } else if (tab === 'colours') {
        body.innerHTML = `${dots('a', 'Body')}${cur.pat === 'solid' ? '' : dots('b', 'Pattern')}${cur.hat === 'none' ? '' : dots('h1', 'Hat')}`;
      } else if (tab === 'pattern') {
        body.innerHTML = `<div class="grid">${PATS.map((p) => tile({ ...cur, pat: p, hat: 'none' }, PAT_NAME[p], cur.pat === p, `t${p}`)).join('')}</div>`;
      } else {
        body.innerHTML = `<div class="grid">${(['none', ...HATS.filter((x) => x !== 'none')] as Hat[]).map((hh) => tile({ ...cur, hat: hh }, HAT_NAME[hh], cur.hat === hh, `h${hh}`)).join('')}</div>`;
      }
      body.scrollTop = scroll ? 0 : top;
    };
    body.addEventListener('click', (e) => {
      const t = (e.target as HTMLElement).closest('button') as HTMLButtonElement | null;
      if (!t) return;
      const k = t.dataset.k;
      if (t.classList.contains('dot')) {
        const f = (t.parentElement as HTMLElement).dataset.f as 'a' | 'b' | 'h1';
        const c = Number(t.dataset.c);
        const x: Outfit = { ...cur, [f]: c };
        // (the limbs follow the body unless the outfit gave them a colour of their own)
        if (f === 'a' && (cur.limb === undefined || cur.limb === cur.a)) delete x.limb;
        return put(x);
      }
      if (!k) return;
      if (k === 'mine') return;
      if (k[0] === 'p') return put({ ...o.presets[Number(k.slice(1))] });
      if (k[0] === 't') return put({ ...cur, pat: k.slice(1) as Pat });
      if (k[0] === 'h') return put({ ...cur, hat: k.slice(1) as Hat, h1: cur.h1 ?? 0xff4060 });
    });
    for (const b of el.querySelectorAll<HTMLButtonElement>('nav button'))
      b.addEventListener('click', () => {
        tab = b.dataset.t as typeof tab;
        draw();
      });
    el.querySelector('[data-a=shuffle]')!.addEventListener('click', () => {
      const r = <T,>(a: readonly T[]) => a[Math.floor(Math.random() * a.length)];
      put({ name: 'My Bean', a: r(PALETTE), b: r(PALETTE), pat: r(PATS), hat: r(HATS), h1: r(PALETTE), h2: r(PALETTE) });
    });
    const done = () => {
      document.removeEventListener('keydown', key, true);
      o.thumbs.cancel();
      el.classList.add('mm-hide');
      this.sync();
      o.onDone();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || (e.key === 'Enter' && !(e.target as HTMLElement).closest?.('button'))) {
        e.preventDefault();
        e.stopPropagation();
        done();
      }
    };
    document.addEventListener('keydown', key, true);
    el.querySelector('[data-a=done]')!.addEventListener('click', done);
    label();
    draw();
    el.classList.remove('mm-hide');
    this.sync();
    (el.querySelector('nav button') as HTMLElement).focus({ preventScroll: true });
  }
  private lockerEl: HTMLElement | null = null;
  get lockerOpen() {
    return !!this.lockerEl && !this.lockerEl.classList.contains('mm-hide');
  }

  /**
   * What's on top decides what else shows: the touch buttons only in play (never over the menu,
   * the results, the pause screen or the lobby), and the menu steps aside for the locker.
   */
  private sync() {
    const over = (e: HTMLElement | null) => !!e && !e.classList.contains('mm-hide');
    const covered = over(this.resultsEl) || over(this.pauseEl) || over(this.lobbyEl) || over(this.lockerEl) || over(this.menuEl);
    this.touchEl?.classList.toggle('mm-hide', covered || this.hudEl.classList.contains('mm-hide'));
    this.menuEl.classList.toggle('locker', over(this.lockerEl));
  }

  // ------------------------------------------------------------------ the party lobby
  lobby(o: { code: string; host: boolean; members: { name: string; color: number; me: boolean; host: boolean }[]; max: number; status?: string; inShow?: boolean; onStart(): void; onLeave(): void }) {
    const l = this.lobbyEl;
    const list = o.members.map((x) => `<div class="${x.me ? 'me' : ''}"><i style="background:${css(x.color)}"></i>${esc(x.name)}${x.host ? '<em>HOST</em>' : ''}</div>`).join('');
    const bots = 24 - o.members.length;
    l.innerHTML = `<div class="panel">
      <div class="k">PARTY CODE</div>
      <div class="code">${esc(o.code || '····')}</div>
      <div class="hint">${o.host ? 'Send friends the link, or they type the code under JOIN' : esc(o.status ?? 'Waiting for the host to start the show')}</div>
      ${o.host && o.code ? `<div class="row"><button class="mm-btn pink" data-a="copy">COPY INVITE LINK</button></div>` : ''}
      <div class="mm-grid mm-members">${list}</div>
      <div class="hint">${o.members.length} / ${o.max} players${bots > 0 ? ` · ${bots} bots fill the show` : ''}</div>
      <div class="row">${o.host ? `<button class="mm-btn" data-a="start" ${o.code ? '' : 'disabled'}>START SHOW</button>` : ''}<button class="mm-btn alt" data-a="leave">LEAVE</button></div>
    </div>`;
    l.querySelector('[data-a=start]')?.addEventListener('click', o.onStart);
    const cp = l.querySelector('[data-a=copy]') as HTMLButtonElement | null;
    cp?.addEventListener('click', () => {
      const url = inviteLink({ join: o.code });
      const done = () => (cp.textContent = 'LINK COPIED');
      navigator.clipboard?.writeText(url).then(done, () => window.prompt('Invite link', url));
    });
    l.querySelector('[data-a=leave]')!.addEventListener('click', o.onLeave);
    l.classList.remove('mm-hide');
    this.sync();
  }
  hideLobby() {
    this.lobbyEl.classList.add('mm-hide');
    this.sync();
  }
  /** a short message at the top of the screen */
  /** a bar running down under the top of the screen (null hides it): the time left on a call, a fuse */
  fuse(f: number | null, color = 0xffffff) {
    const el = this.fuseEl ?? (this.fuseEl = this.hudEl.appendChild(h('div', 'mm-fuse')));
    el.classList.toggle('mm-hide', f === null);
    if (f === null) return;
    el.innerHTML || (el.innerHTML = '<i></i>');
    const b = el.firstChild as HTMLElement;
    b.style.width = `${Math.max(0, Math.min(1, f)) * 100}%`;
    b.style.background = css(color);
  }
  private fuseEl: HTMLElement | null = null;

  /** a bar that fills as something charges: your boost, a giant's belly flop (null hides it) */
  meter(f: number | null, label = '', ready = false) {
    const el = this.meterEl ?? (this.meterEl = this.hudEl.appendChild(h('div', 'mm-meter', '<i></i><b></b>')));
    el.classList.toggle('mm-hide', f === null);
    if (f === null) return;
    el.classList.toggle('hot', ready);
    (el.children[0] as HTMLElement).style.width = `${Math.max(0, Math.min(1, f)) * 100}%`;
    const b = el.children[1] as HTMLElement;
    if (b.textContent !== label) b.textContent = label;
  }
  private meterEl: HTMLElement | null = null;

  /** a little number jumping up from the middle of the screen (+3) */
  pop(text: string, big = false) {
    const el = this.popEl ?? (this.popEl = this.layer('mm-pops'));
    const b = h('b', big ? 'big' : '');
    b.textContent = text;
    // (each in its own place, so a run of them reads as a run and not as a smudge)
    const k = this.popK++ % 5;
    b.style.left = `${[50, 39, 61, 44, 56][k]}%`;
    b.style.top = `${[46, 50, 50, 41, 41][k]}%`;
    while (el.childElementCount >= 5) el.firstElementChild!.remove();
    el.appendChild(b);
    window.setTimeout(() => b.remove(), 800);
  }
  private popEl: HTMLElement | null = null;
  private popK = 0;

  /** the colour called, out of the way at the top (null hides it) */
  call(text: string | null, color = 0) {
    const el = this.callEl ?? (this.callEl = this.layer('mm-call mm-hide'));
    el.classList.toggle('mm-hide', !text);
    // (the announcer's shouts make room under it)
    document.body.classList.toggle('mm-has-call', !!text);
    if (text && el.dataset.k !== text) {
      el.dataset.k = text;
      el.innerHTML = `<b style="--cc:${css(color)}">${esc(text)}</b>`;
    }
    if (!text) el.dataset.k = '';
  }
  private callEl: HTMLElement | null = null;

  /** an arrow at the screen's edge pointing at something off it (null hides it) */
  arrow(o: { x: number; y: number; a: number; text: string; color: number } | null) {
    const el = this.arrowEl ?? (this.arrowEl = this.layer('mm-point mm-hide'));
    el.classList.toggle('mm-hide', !o);
    if (!o) return;
    el.style.transform = `translate(${o.x.toFixed(0)}px, ${o.y.toFixed(0)}px)`;
    if (el.dataset.k !== o.text) {
      el.dataset.k = o.text;
      el.innerHTML = `<i></i><b>${esc(o.text)}</b>`;
      el.style.setProperty('--ac', css(o.color));
    }
    (el.firstElementChild as HTMLElement).style.transform = `rotate(${o.a.toFixed(2)}rad)`;
  }
  private arrowEl: HTMLElement | null = null;

  /** a call from the announcer: big enough to read, up out of the way of the action */
  shout(text: string, sub = '', ms = 1700) {
    const el = this.shoutEl ?? (this.shoutEl = this.layer('mm-shout mm-hide'));
    el.innerHTML = `<div><b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    el.classList.remove('mm-hide');
    clearTimeout(this.shoutT);
    this.shoutT = window.setTimeout(() => el.classList.add('mm-hide'), ms);
  }
  private shoutEl: HTMLElement | null = null;
  private shoutT = 0;

  /** the stars you've got */
  /** the rows of the board down the left (the stars sit under it) */
  private boardRows = 0;
  /** where the stars go when something else has their corner (the kart race's panel and standings): px from the top, 0 for the usual place */
  starsTop = 0;
  stars(n: number | null, sub = '', ready = false) {
    const el = this.starsEl ?? (this.starsEl = this.layer('mm-stars mm-hide'));
    el.classList.toggle('mm-hide', n === null);
    el.classList.toggle('ready', ready);
    if (n === null) return;
    const top = this.starsTop ? `${this.starsTop}px` : this.boardRows ? `${80 + this.boardRows * 30}px` : '';
    if (el.style.top !== top) el.style.top = top;
    if (el.dataset.s !== sub) {
      el.dataset.s = sub;
      el.dataset.k = '';
    }
    if (el.dataset.k === `${n}`) return;
    el.dataset.k = `${n}`;
    el.innerHTML = `<b>★ ${n}</b>${sub ? `<i>${sub}</i>` : ''}`;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }
  private starsEl: HTMLElement | null = null;

  /** speed lines round the edge of the screen (0: none) */
  speed(k: number) {
    const el = this.speedEl ?? (this.speedEl = this.layer('mm-speed'));
    if (Math.abs(k - this.speedK) < 0.02) return;
    this.speedK = k;
    el.style.opacity = k.toFixed(2);
  }
  private speedEl: HTMLElement | null = null;
  private speedK = -1;

  note(text: string, ms = 3500) {
    this.noteEl.innerHTML = `<div>${esc(text)}</div>`;
    this.noteEl.classList.remove('mm-hide');
    clearTimeout(this.noteT);
    this.noteT = window.setTimeout(() => this.noteEl.classList.add('mm-hide'), ms);
  }
  design(name: string, kind: string) {
    const d = this.menuEl.querySelector('.mm-dname');
    if (d) d.innerHTML = `<b>${esc(name)}</b><small>${esc(kind)}</small>`;
  }
  hideMenu() {
    this.menuEl.classList.add('mm-hide');
    this.sync();
  }

  // ------------------------------------------------------------------ round card, countdown, banner
  card(o: { n: number; total: number; name: string; kind: string; goal: string; blurb: string; team?: { name: string; color: number } | null }) {
    this.cardEl.innerHTML = `<div class="box">${o.team ? `<div class="team" style="--tc:${css(o.team.color)}">YOU'RE ON TEAM ${esc(o.team.name)}</div>` : ''}
      <div class="rn">${o.n === o.total ? 'The Final' : `Round ${o.n} of ${o.total}`}</div>
      <div class="nm">${esc(o.name)}</div>
      <div class="kind">${esc(o.kind)}</div>
      <div class="goal">${esc(o.goal)}</div>
      <div class="blurb">${esc(o.blurb)}</div>
      <div class="skip">SPACE / TAP TO SKIP</div></div>`;
    this.cardEl.classList.remove('mm-hide');
  }
  /**
   * The round wheel: a reel of every round spins and lands on the next one (resolves when it's
   * settled). `quick`: no wheel.
   */
  reveal(pool: { name: string; kind: string }[], pick: { name: string; kind: string }, n: number, total: number, quick = false) {
    if (quick) return Promise.resolve();
    const el = this.revealEl ?? (this.revealEl = this.layer('mm-reveal mm-hide'));
    const items: { name: string; kind: string }[] = [];
    const others = pool.filter((x) => x.name !== pick.name && x.kind !== 'final');
    for (let k = 0; k < 22; k++) items.push(others[(k * 7 + Math.floor(Math.random() * others.length)) % others.length]);
    items.push(pick, others[0], others[1 % others.length]);
    const final = pick.kind === 'final';
    const label = (k: string) => (k === 'survival' ? 'SURVIVAL' : k === 'team' ? 'TEAM' : k === 'score' ? 'SCORE' : k === 'final' ? 'FINAL' : 'RACE');
    el.innerHTML = `<div class="wrap">
      <div class="hd">${final ? 'THE FINAL' : `ROUND ${n} OF ${total}`}</div>
      <div class="win"><div class="reel">${items.map((x) => `<div class="it k-${x.kind}"><b>${esc(x.name)}</b><i>${label(x.kind)}</i></div>`).join('')}</div></div>
    </div>`;
    el.classList.remove('mm-hide', 'landed');
    const reel = el.querySelector('.reel') as HTMLElement;
    const ITEM = 92;
    const target = (items.length - 4) * ITEM;
    reel.style.transform = 'translateY(0)';
    return new Promise<void>((done) => {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          reel.style.transition = 'transform 1.05s cubic-bezier(0.12, 0.72, 0.16, 1.02)';
          reel.style.transform = `translateY(${-target}px)`;
        }),
      );
      window.setTimeout(() => el.classList.add('landed'), 1080);
      window.setTimeout(() => {
        el.classList.add('mm-hide');
        done();
      }, 1500);
    });
  }
  private revealEl: HTMLElement | null = null;

  /** the team round's score bar (null hides it) */
  teams(list: { name: string; color: number; share: number; mine: boolean; label?: string }[] | null) {
    const el = this.teamEl ?? (this.teamEl = this.hudEl.appendChild(h('div', 'mm-teams')));
    el.classList.toggle('mm-hide', !list);
    if (!list) {
      document.body.classList.remove('mm-has-board');
      return void (this.boardRows = 0);
    }
    el.classList.toggle('board', list.some((t) => t.label !== undefined));
    document.body.classList.toggle('mm-has-board', el.classList.contains('board'));
    this.boardRows = el.classList.contains('board') ? list.length : 0;
    const key = list.map((t) => t.name).join();
    if (el.dataset.k !== key) {
      el.dataset.k = key;
      el.innerHTML = list.map((t) => `<div class="tm${t.mine ? ' mine' : ''}" style="--tc:${css(t.color)}"><span class="nm">${t.name}</span><span class="bar"><i></i></span><span class="pc"></span></div>`).join('');
    }
    const rows = el.querySelectorAll('.tm');
    const lead = Math.max(...list.map((t) => t.share));
    list.forEach((t, k) => {
      const r = rows[k] as HTMLElement;
      (r.querySelector('i') as HTMLElement).style.width = `${Math.min(100, (t.share / Math.max(0.34, lead)) * 100)}%`;
      (r.querySelector('.pc') as HTMLElement).textContent = t.label ?? `${Math.round(t.share * 100)}%`;
    });
  }
  private teamEl: HTMLElement | null = null;

  hideCard() {
    this.cardEl.classList.add('mm-hide');
  }
  count(text: string) {
    this.countEl.innerHTML = `<b class="${text === 'GO!' ? 'go' : ''}">${text}</b>`;
    this.countEl.classList.remove('mm-hide');
    clearTimeout(this.bannerT);
    if (text === 'GO!') this.bannerT = window.setTimeout(() => this.countEl.classList.add('mm-hide'), 900);
  }
  banner(text: string, tone: 'good' | 'bad' | 'gold', sub = '', ms = 2600) {
    this.bannerEl.className = 'mm-layer mm-banner ' + tone;
    this.bannerEl.innerHTML = `<div class="box"><b>${esc(text)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
    clearTimeout(this.bannerT);
    if (ms > 0) this.bannerT = window.setTimeout(() => this.bannerEl.classList.add('mm-hide'), ms);
  }
  hideBanner() {
    this.bannerEl.classList.add('mm-hide');
    this.countEl.classList.add('mm-hide');
  }

  // ------------------------------------------------------------------ HUD
  hud(show: boolean) {
    this.hudEl.classList.toggle('mm-hide', !show);
    this.tagsEl.classList.toggle('mm-hide', !show);
    this.sync();
  }
  hudData(o: { title: string; status: string; pos?: number; total?: number; posNote?: string; timer?: string; dash: number; spectate?: string; race: boolean; keys: boolean }) {
    const q = (k: string) => this.hudEl.querySelector(`[data-k=${k}]`) as HTMLElement;
    q('title').textContent = o.title;
    q('status').textContent = o.status;
    const tm = q('timer');
    tm.classList.toggle('mm-hide', !o.timer);
    if (o.timer) tm.textContent = o.timer;
    const pos = this.hudEl.querySelector('.mm-pos') as HTMLElement;
    pos.innerHTML = o.pos ? `${o.pos}<sup>${ordinal(o.pos)}</sup><small>${o.posNote ?? `of ${o.total}`}</small>` : '';
    (this.hudEl.querySelector('.mm-dash') as HTMLElement).style.setProperty('--k', String(o.dash));
    const sp = this.hudEl.querySelector('.mm-spec') as HTMLElement;
    sp.classList.toggle('mm-hide', !o.spectate);
    if (o.spectate) sp.textContent = o.spectate;
    this.progEl.classList.toggle('mm-hide', !o.race);
    (this.hudEl.querySelector('.mm-keys') as HTMLElement).classList.toggle('mm-hide', !o.keys);
  }
  /** the race bar: a dot per marble at its share of the course */
  progress(list: { id: number; f: number; color: number; me: boolean; out: boolean }[]) {
    const seen = new Set<number>();
    for (const p of list) {
      seen.add(p.id);
      let d = this.dots.get(p.id);
      if (!d) {
        d = h('i', p.me ? 'me' : '');
        d.style.background = css(p.color);
        this.progEl.appendChild(d);
        this.dots.set(p.id, d);
      }
      d.style.left = `${Math.max(0, Math.min(1, p.f)) * 100}%`;
      d.style.opacity = p.out ? '0.25' : '1';
    }
    for (const [id, d] of this.dots) if (!seen.has(id)) {
      d.remove();
      this.dots.delete(id);
    }
  }

  tag(id: number, name: string, x: number, y: number, show: boolean, me: boolean, human = false) {
    let e = this.tags.get(id);
    if (!e) {
      e = h('div', me ? 'me' : human ? 'pal' : '');
      e.textContent = name;
      this.tagsEl.appendChild(e);
      this.tags.set(id, e);
    }
    if (!show) {
      if (e.style.display !== 'none') e.style.display = 'none';
      return;
    }
    if (e.style.display === 'none') e.style.display = '';
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
  }
  clearTags() {
    for (const e of this.tags.values()) e.remove();
    this.tags.clear();
    for (const d of this.dots.values()) d.remove();
    this.dots.clear();
  }

  // ------------------------------------------------------------------ results, champion
  results(o: { title: string; sub: string; rows: Row[]; next: string; onNext(): void; extra?: { label: string; on(): void }; auto?: number; wait?: boolean }) {
    const r = this.resultsEl;
    const rows = o.rows
      .map(
        (x, k) =>
          `<div class="${x.state === 'out' ? 'out' : ''} ${x.me ? 'me' : ''} ${x.state === 'win' ? 'win' : ''}" style="animation-delay:${Math.min(k * 0.025, 0.6)}s"><i style="background:${css(x.color)}"></i>${esc(x.name)}${x.style ? `<small>${esc(x.style)}</small>` : ''}<em>${esc(x.note ?? (x.state === 'q' ? 'IN' : x.state === 'win' ? 'CROWN' : x.state === 'out' ? 'OUT' : ''))}</em></div>`,
      )
      .join('');
    r.innerHTML = `<div class="panel"><h2>${esc(o.title)}</h2><div class="sub">${esc(o.sub)}</div><div class="mm-grid">${rows}</div>
      <div class="row"><button class="mm-btn" data-a="next" ${o.wait ? 'disabled' : ''}>${esc(o.next)}</button>${o.extra ? `<button class="mm-btn alt" data-a="extra">${esc(o.extra.label)}</button>` : ''}</div>
      ${o.auto ? `<div class="mm-auto">Continuing in <span>${o.auto}</span>…</div>` : ''}</div>`;
    r.querySelector('[data-a=next]')!.addEventListener('click', o.onNext);
    if (o.extra) r.querySelector('[data-a=extra]')!.addEventListener('click', o.extra.on);
    r.classList.remove('mm-hide');
    this.sync();
  }
  autoCount(n: number) {
    const s = this.resultsEl.querySelector('.mm-auto span');
    if (s) s.textContent = String(Math.max(0, Math.ceil(n)));
  }
  hideResults() {
    this.resultsEl.classList.add('mm-hide');
    this.sync();
  }

  pause(show: boolean, o?: { onResume(): void; onMusic(): void; onQuit(): void; music: boolean; online?: boolean }) {
    this.pauseEl.classList.toggle('mm-hide', !show);
    this.sync();
    if (!show || !o) return;
    this.pauseEl.innerHTML = `<div class="panel"><h2>${o.online ? 'Menu' : 'Paused'}</h2>
      ${o.online ? '<div class="hint">The show goes on while you look</div>' : ''}
      <button class="mm-btn" data-a="r">RESUME</button>
      <button class="mm-btn alt" data-a="m">MUSIC: ${o.music ? 'ON' : 'OFF'}</button>
      <button class="mm-btn alt" data-a="q">${o.online ? 'LEAVE PARTY' : 'QUIT SHOW'}</button></div>`;
    this.pauseEl.querySelector('[data-a=r]')!.addEventListener('click', o.onResume);
    this.pauseEl.querySelector('[data-a=m]')!.addEventListener('click', o.onMusic);
    this.pauseEl.querySelector('[data-a=q]')!.addEventListener('click', o.onQuit);
  }

  // ------------------------------------------------------------------ touch
  private touchControls() {
    const t: { x: number; y: number; jump: boolean; dash: boolean; grab: boolean; hold: boolean } = { x: 0, y: 0, jump: false, dash: false, grab: false, hold: false };
    this.touch = t;
    const layer = (this.touchEl = this.layer('mm-touch mm-hide'));
    const stick = h('div', 'mm-stick');
    const knob = h('i');
    stick.appendChild(knob);
    layer.appendChild(stick);
    let id = -1;
    const move = (e: PointerEvent) => {
      const r = stick.getBoundingClientRect();
      let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
      let y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const l = Math.hypot(x, y);
      if (l > 1) (x /= l), (y /= l);
      t.x = x;
      t.y = -y;
      knob.style.transform = `translate(${x * 44}px, ${y * 44}px)`;
    };
    stick.addEventListener('pointerdown', (e) => {
      id = e.pointerId;
      stick.setPointerCapture(id);
      move(e);
    });
    stick.addEventListener('pointermove', (e) => e.pointerId === id && move(e));
    const up = () => {
      id = -1;
      t.x = t.y = 0;
      knob.style.transform = '';
    };
    stick.addEventListener('pointerup', up);
    stick.addEventListener('pointercancel', up);
    for (const [cls, label, k] of [['j', 'JUMP', 'jump'], ['d', 'DIVE', 'dash'], ['g', 'GRAB', 'grab']] as const) {
      const b = h('button', 'mm-tbtn ' + cls, label);
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        t[k] = true;
        if (k === 'jump') t.hold = true;
      });
      // (the jump button held: the jetpacks)
      if (k === 'jump') for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => (t.hold = false));
      // (grab is held)
      if (k === 'grab') for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => (t.grab = false));
      layer.appendChild(b);
    }
  }
}
