import { el, esc } from './hud.ts';
import { prefs, savePrefs, type Game } from './game.ts';
import type { Actor } from './match.ts';
import type { Net } from './net.ts';
import { KITES, TRAILS, levelOf } from './progress.ts';
import { inviteLink } from '../core/invite';
import { GROUPS, bind, key, standard, title, type Do } from './keys.ts';

/** The quayside: choose a sailor, gather friends, set off; and the panels for pausing and for the end. */
export class Menu {
  private g: Game;
  private root: HTMLElement;
  private who: HTMLElement;
  private side: HTMLElement;
  private log: HTMLElement;
  private kits: HTMLElement;
  private sub: HTMLElement;
  private panel: HTMLElement | null = null;
  private faces: Record<string, string>;

  constructor(g: Game, faces: Record<string, string>) {
    this.g = g;
    this.faces = faces;
    this.root = el('div', 'menu', '', g.hud.root);
    el('div', 'mark1 sh', '<h1>Kite<u>fall</u></h1><div class="sub">Eighteen places to land. One kite left flying.</div>', this.root);
    el('a', 'back', 'All games', this.root).setAttribute('href', 'play.html');
    this.who = el('div', 'who sh', '<h2></h2><p></p><div class="cast"></div>', this.root);
    const c = this.who.querySelector('.cast')!;
    for (const id of g.cast.ids) {
      const b = el<HTMLButtonElement>('button', '', '', c as HTMLElement);
      b.type = 'button';
      b.dataset.id = id;
      b.setAttribute('aria-label', g.cast.meta(id).name);
      b.style.backgroundImage = `url(${faces[id]})`;
      b.onclick = () => this.pick(id);
    }
    this.kits = el('div', 'kits', '', this.who);
    this.log = el('div', 'log sh', '', this.root);
    this.sub = this.root.querySelector('.sub')!;
    this.side = el('div', 'side', '', this.root);
    this.draw();
    this.pick(g.cast.ids.includes(prefs.skin) ? prefs.skin : 'juno', true);
  }
  private pick(id: string, quiet = false) {
    prefs.skin = id;
    savePrefs();
    const m = this.g.cast.meta(id);
    this.who.querySelector('h2')!.textContent = m.name;
    this.who.querySelector('p')!.textContent = m.title;
    this.who.querySelectorAll('button').forEach((b) => (b.classList.toggle('on', b.dataset.id === id), b.setAttribute('aria-pressed', String(b.dataset.id === id))));
    this.ledger();
    if (!quiet) this.g.setStand(id), this.g.snd.play('ui'), this.g.net?.hello();
  }
  private seg(label: string, opts: [string, unknown][], now: unknown, set: (v: never) => void): HTMLElement {
    const w = el('div');
    el('label', '', label, w);
    const s = el('div', 'seg', '', w);
    for (const [n, v] of opts) {
      const b = el<HTMLButtonElement>('button', v === now ? 'on' : '', n, s);
      b.type = 'button';
      b.onclick = () => {
        set(v as never);
        savePrefs();
        this.g.snd.play('ui');
        s.querySelectorAll('button').forEach((q) => q.classList.toggle('on', q === b));
      };
    }
    return w;
  }
  /** how far along they are, and the day's errands */
  private ledger() {
    const p = this.g.prog, l = p.level;
    this.log.innerHTML = `<div class="lv"><b>${l.level}</b><div class="bar"><i style="transform:scaleX(${(l.into / l.need).toFixed(3)})"></i></div><small>${p.s.wins ? `${p.s.wins} ${p.s.wins === 1 ? 'win' : 'wins'}` : `${l.into} / ${l.need}`}</small></div><ul>${p.errands().map((e) => `<li class="${e.done ? 'done' : ''}"><span>${e.t}</span><b>${e.done ? `+${e.xp}` : `${e.did} / ${e.n}`}</b></li>`).join('')}</ul>`;
    this.kits.innerHTML = '';
    const row = (list: { name: string; at: number }[], now: number, paint: (n: number) => string, set: (n: number) => void, what: string) =>
      list.forEach((k, n) => {
        const b = el<HTMLButtonElement>('button', n === now ? 'on' : '', '', this.kits);
        b.type = 'button';
        b.style.background = paint(n);
        b.disabled = l.level < k.at;
        b.dataset.l = String(k.at);
        b.title = b.disabled ? `${k.name} ${what}: level ${k.at}` : `${k.name} ${what}`;
        b.setAttribute('aria-label', b.title);
        b.onclick = () => (set(n), p.save(), this.g.snd.play('ui'), this.g.net?.hello(), this.ledger());
      });
    const hex = (c: number) => '#' + c.toString(16).padStart(6, '0'), own = this.g.cast.meta(prefs.skin).kite;
    row(KITES, p.s.kite, (n) => { const c = n ? KITES[n].c : own; return `linear-gradient(135deg, ${hex(c[0])} 0 50%, ${hex(c[1])} 50%)`; }, (n) => (p.s.kite = n), 'kite');
    el('div', '', '', this.kits).style.cssText = 'flex-basis:100%;height:.1em';
    row(TRAILS, p.s.trail, (n) => (n ? `linear-gradient(0deg, ${TRAILS[n].c.map((c) => `rgb(${c.map((v) => Math.round(255 * Math.min(1, v / Math.max(...c)) ** 0.6)).join(' ')})`).join(', ')}${TRAILS[n].c.length < 2 ? ', #fff3dc' : ''})` : 'rgba(255,243,220,.16)'), (n) => (p.s.trail = n), 'trail');
  }
  private building = () => this.seg('Building', [['On', 0], ['Off', 1]], prefs.bare ? 1 : 0, (v: number) => (prefs.bare = !!v));
  private level = () => this.seg('Bots play like', [['New to it', 0], ['Regulars', 1], ['Experts', 2], ['A mix', 3]], prefs.level, (v) => (prefs.level = v));
  private count = () => this.seg('How many on the ferry', [['20', 20], ['30', 30], ['40', 40]], prefs.crew, (v) => (prefs.crew = v));
  private naming(o: HTMLElement) {
    el('label', '', 'Your name', o);
    const nm = el<HTMLInputElement>('input', '', '', o);
    nm.value = prefs.name;
    nm.maxLength = 14;
    nm.placeholder = 'Sailor';
    nm.setAttribute('aria-label', 'Your name');
    nm.oninput = () => ((prefs.name = nm.value.trim()), savePrefs());
    nm.onchange = () => this.g.net?.hello();
    nm.style.marginBottom = '.8em';
  }
  /** the right-hand side: alone, or the crew gathering on the quay */
  draw() {
    const g = this.g, n = g.net, s = this.side;
    // (somebody half way through typing isn't interrupted)
    if (n && s.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement && s.dataset.k === n.code + n.crew.length + n.status) return;
    s.dataset.k = n ? n.code + n.crew.length + n.status : '';
    s.innerHTML = '';
    this.ledger();
    this.sub.hidden = this.log.hidden = !!n;
    s.classList.toggle('crewed', !!n);
    (this.root.querySelector('.back') as HTMLElement).hidden = !!n;
    const o = el('div', 'opts', '', s);
    if (n) this.crewed(n, o, s);
    else {
      o.append(this.seg('Sail as', [['Alone', 0], ['A pair', 1], ['A crew of four', 2]], prefs.mode, (v) => (prefs.mode = v)));
      o.append(this.building());
      o.append(this.level());
      o.append(this.count());
      this.naming(o);
      const b = el<HTMLButtonElement>('button', 'cta', 'Set sail', s);
      b.type = 'button';
      b.onclick = () => (g.snd.start(), g.solo());
      const f = el<HTMLButtonElement>('button', 'cta two', 'Play with friends', s);
      f.type = 'button';
      f.onclick = () => (g.snd.start(), this.friends());
    }
    const k = el<HTMLButtonElement>('button', 'ctl', 'Controls and settings', s);
    k.type = 'button';
    k.onclick = () => this.settings(() => {}, 'Done');
  }
  /** start a crew, or join one */
  private friends() {
    this.close();
    const g = this.g, p = (this.panel = el('div', 'panel', '', g.hud.root)), b = el('div', 'in', '<h2>Play with friends</h2>', p);
    b.style.width = '34em';
    const go = el<HTMLButtonElement>('button', 'cta', 'Start a crew', b);
    go.onclick = () => (this.close(), g.host());
    el('p', '', 'You get a link and a four-letter code to send them. Up to eight of you, on any computers.', b).style.cssText = 'font-size:1.2em;line-height:1.35;margin:.9em 0 1.4em';
    el('label', '', 'Got a code from a friend?', b).style.cssText = 'display:block;font-size:1.2em;margin-bottom:.4em';
    const r = el('div', 'opts', '', b);
    r.style.cssText = 'display:flex;gap:.6em;margin:0 0 .4em;padding:0;background:none';
    const i = el<HTMLInputElement>('input', '', '', r);
    i.placeholder = 'CODE';
    i.maxLength = 4;
    i.style.cssText = 'flex:1;min-width:0;text-transform:uppercase;text-align:center;font-size:1.8em;letter-spacing:.2em';
    i.setAttribute('aria-label', 'Crew code');
    const j = el<HTMLButtonElement>('button', 'alt', 'Join', r);
    j.style.cssText = 'width:7em;margin:0;font-size:1.3em';
    const join = () => i.value.trim().length === 4 && (this.close(), g.join(i.value.trim().toUpperCase()));
    j.onclick = join;
    // (a handler that returns false blocks the key, so this one returns nothing)
    i.onkeydown = (e) => { if (e.key === 'Enter') join(); };
    const x = el<HTMLButtonElement>('button', 'alt', 'Back', b);
    x.onclick = () => this.close();
    i.focus();
  }
  private crewed(n: Net, o: HTMLElement, s: HTMLElement) {
    const g = this.g;
    if (n.status && !n.crew.length) {
      el('div', 'note', esc(n.status), o);
      const l = el<HTMLButtonElement>('button', 'wide', 'Back', o);
      l.style.margin = '0';
      return void (l.onclick = () => g.leave());
    }
    el('label', '', n.host ? 'Send friends this code, or the link' : 'Crew', o);
    el('div', 'code', [...n.code].map((c) => `<span>${c}</span>`).join(''), o);
    if (n.host) {
      const c = el<HTMLButtonElement>('button', 'wide', 'Copy the link', o);
      c.onclick = () => {
        const done = () => ((c.textContent = 'Link copied. Paste it to your friends'), setTimeout(() => (c.textContent = 'Copy the link'), 2600)), url = inviteLink({ join: n.code });
        g.snd.play('ui');
        const by = () => { const t = el<HTMLTextAreaElement>('textarea', '', '', document.body); t.value = url; t.select(); try { document.execCommand('copy'); done(); } catch { window.prompt('Invite link', url); } t.remove(); };
        navigator.clipboard?.writeText ? navigator.clipboard.writeText(url).then(done, by) : by();
      };
    }
    if (n.status) el('div', 'note', esc(n.status), o);
    const l = el('ul', 'ship', '', o), apart = !n.opts.together;
    for (const c of n.crew) {
      const li = el('li', '', `<i></i>${esc(c.name)}${c.id === n.you ? ' (you)' : ''}${c.id === 1 ? '<em>Skipper</em>' : ''}`, l);
      (li.querySelector('i') as HTMLElement).style.backgroundImage = `url(${this.faces[c.skin]})`;
    }
    if (n.crew.length < 2) el('li', 'none', '<i></i>Waiting for friends', l);
    l.classList.toggle('many', n.crew.length > 2);
    const w = el('div', 'seg', '', o);
    for (const [t, f] of [['Wave', () => g.greet(0)], ['Dance', () => g.greet(1)], ['Leave', () => g.leave()]] as [string, () => void][]) { const b = el<HTMLButtonElement>('button', '', t, w); b.type = 'button'; b.onclick = f; }
    if (n.host) {
      o.append(this.seg('Friends are', [['On my crew', 1], ['Against me', 0]], prefs.together ? 1 : 0, (v: number) => ((prefs.together = !!v), n.hello())));
      o.append(this.building());
      o.append(this.seg('Bots', [['New', 0], ['Regular', 1], ['Expert', 2], ['Mix', 3]], prefs.level, (v) => (prefs.level = v)));
      o.append(this.seg('On the ferry', [['Just us', 0], ['20', 20], ['40', 40]], prefs.crew === 30 ? 40 : prefs.crew, (v) => (prefs.crew = v)));
    } else el('div', 'note', apart ? 'Every sailor for themselves. The skipper sets sail.' : 'You are all on one crew. The skipper sets sail.', o);
    this.naming(o);
    const b = el<HTMLButtonElement>('button', 'cta', n.host ? 'Set sail' : 'Waiting', s);
    b.type = 'button';
    b.disabled = !n.host;
    b.onclick = () => (g.snd.start(), n.launch());
  }
  show(on: boolean) {
    this.root.hidden = !on;
    this.close();
    if (on) this.draw();
  }
  private stop: (() => void) | null = null;
  close() {
    this.stop?.();
    this.panel?.remove();
    this.panel = null;
  }
  private settings(done: () => void, label: string, leave = false) {
    this.close();
    const g = this.g, p = (this.panel = el('div', 'panel', '', g.hud.root)), b = el('div', 'in', `<h2>${leave ? 'Becalmed' : 'Controls'}</h2>`, p);
    b.classList.add('wide');
    const cols = el('div', 'cols', '', b), ks = el('div', 'keys', '', cols), sc = el('div', 'set', '', cols);
    const list = (ask: Do | '' = '') => {
      ks.innerHTML = '';
      for (const [n, l] of GROUPS) {
        const c = el('div', 'grp', `<h3>${n}</h3>`, ks);
        for (const d of l) {
          if (typeof d !== 'string') { el('div', '', `<span>${d[0]}</span><span class="key">${d[1]}</span>`, c); continue; }
          const w = el('div', '', `<span>${title(d)}</span>`, c), q = el<HTMLButtonElement>('button', ask === d ? 'key ask' : 'key', ask === d ? 'Press a key' : key(d), w);
          q.type = 'button';
          q.dataset.d = d;
          q.setAttribute('aria-label', `${title(d)}: ${key(d)}. Press to change`);
          q.onclick = () => wait(d);
        }
      }
    };
    const wait = (d: Do) => {
      this.stop?.();
      list(d);
      const on = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopImmediatePropagation();
        this.stop?.();
        if (e.code && e.code !== 'Escape' && !/^(Meta|OS|F\d)/.test(e.code)) bind(d, e.code), g.hud.rekey(), g.snd.play('ui');
        list();
        (ks.querySelector(`[data-d="${d}"]`) as HTMLElement | null)?.focus();
      };
      addEventListener('keydown', on, true);
      this.stop = () => (removeEventListener('keydown', on, true), (this.stop = null));
    };
    list();
    const row = el('div', 'krow', '<p>Click a key to change it.</p>', sc), rs = el<HTMLButtonElement>('button', 'alt', 'Standard keys', row);
    rs.type = 'button';
    rs.onclick = () => (this.stop?.(), standard(), g.hud.rekey(), list(), g.snd.play('ui'));
    const set = el('div', 'opts two', '', sc);
    set.append(this.seg('Show keys while playing', [['On', true], ['Off', false]], prefs.guide, (v) => (prefs.guide = v)));
    set.append(this.seg('Let go to confirm an edit', [['On', true], ['Off', false]], prefs.relEdit, (v) => (prefs.relEdit = v)));
    set.append(this.seg('One-press edits', [['On', true], ['Off', false]], prefs.easyEdit, (v) => (prefs.easyEdit = v)));
    set.append(this.seg('Full screen while playing', [['On', true], ['Off', false]], prefs.full, (v: boolean) => ((prefs.full = v), !v && document.fullscreenElement && void document.exitFullscreen())));
    const sl = el('div', 'sliders', '', sc);
    const range = (n: string, v: number, lo: number, hi: number, f: (v: number) => void) => {
      const l = el('label', '', n, sl), r = el<HTMLInputElement>('input', '', '', l);
      r.type = 'range';
      r.min = String(lo);
      r.max = String(hi);
      r.step = '0.01';
      r.value = String(v);
      r.oninput = () => (f(+r.value), savePrefs());
    };
    range('Mouse speed', prefs.sens, 0.2, 3, (v) => (prefs.sens = v));
    range('Scope speed', prefs.scope, 0.2, 3, (v) => (prefs.scope = v));
    range('Sound', prefs.sfx, 0, 1, (v) => ((prefs.sfx = g.snd.vol.sfx = v), g.snd.levels()));
    range('Music', prefs.music, 0, 1, (v) => ((prefs.music = g.snd.vol.music = v), g.snd.levels()));
    const d = el<HTMLButtonElement>('button', 'cta', label, sc);
    d.onclick = () => (this.close(), done());
    if (leave) {
      const l = el<HTMLButtonElement>('button', 'alt', 'Back to the quay', sc);
      l.onclick = () => (this.close(), g.quit());
    }
    d.focus({ preventScroll: true });
    b.scrollTop = 0;
  }
  pause(on: boolean) {
    if (on) this.settings(() => this.g.pause(false), 'Carry on', true);
    else this.close();
  }
  end(me: Actor, of: number, won: boolean, online: boolean) {
    this.close();
    const g = this.g, p = (this.panel = el('div', 'end sh', '', g.hud.root));
    el('h2', '', won ? 'Last kite flying' : `${me.place}${['th', 'st', 'nd', 'rd'][me.place % 100 > 10 && me.place % 100 < 14 ? 0 : me.place % 10 < 4 ? me.place % 10 : 0]} of ${of}`, p);
    el('p', '', won ? (g.m && g.m.size > 1 ? 'Your crew has the island until the next ferry.' : 'The island is yours until the next ferry.') : 'Your kite has carried you safely home.', p);
    el('div', 'st', `<div><b>${me.kills}</b><span>sent home</span></div><div><b>${Math.round(me.dealt)}</b><span>damage</span></div><div><b>${Math.floor((g.m?.t ?? 0) / 60)}:${String(Math.floor((g.m?.t ?? 0) % 60)).padStart(2, '0')}</b><span>ashore</span></div>`, p);
    const L = g.prog, lv = L.level, was = levelOf(Math.max(0, Math.floor(L.s.xp - L.got)));
    const x = el('div', 'xp', `<b>${lv.level}</b><div><i></i></div><span>+${Math.round(L.got)}</span>`, p), got = [...KITES, ...TRAILS].filter((k) => k.at > was.level && k.at <= lv.level);
    requestAnimationFrame(() => requestAnimationFrame(() => ((x.querySelector('i') as HTMLElement).style.transform = `scaleX(${lv.into / lv.need})`)));
    if (lv.level > was.level) el('p', 'new', `Level ${lv.level}${got.length ? `. New: ${got.map((k) => k.name).join(', ')}` : ''}`, p);
    const b = el<HTMLButtonElement>('button', 'cta', online ? 'To the quay' : 'Sail again', p);
    b.onclick = () => (this.close(), online ? g.quit() : g.solo());
    if (!online) {
      const q = el<HTMLButtonElement>('button', 'alt', 'Back to the quay', p);
      q.onclick = () => (this.close(), g.quit());
    }
    void this.faces;
  }
}
