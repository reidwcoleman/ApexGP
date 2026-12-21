import { el, esc } from './hud.ts';
import { prefs, savePrefs, type Game } from './game.ts';
import type { Actor } from './match.ts';
import type { Net } from './net.ts';
import { FEATS, KITES, PASS, RARE, SEASON, TRAILS, levelOf, type Reward } from './progress.ts';
import { FIRST, OUTFITS, skinOf } from './cast.ts';
import { EMOTES } from './emotes.ts';
import { TIERS } from './arms.ts';
import { inviteLink } from '../core/invite';
import { GROUPS, bind, key, standard, title, type Do } from './keys.ts';

/** The quayside: the lobby (play, locker, pass), gathering friends, and the panels for pausing and for the end. */
type Tab = 'play' | 'locker' | 'pass';
type Shelf = 'skin' | 'emote' | 'kite' | 'trail';
const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
const KITE = (a: string, b: string) => `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 34 17 20 37 6 17Z" fill="${a}"/><path d="M20 3 34 17 20 17ZM20 17 20 37 6 17Z" fill="${b}"/><path d="M20 3V37M6 17H34" stroke="rgba(10,29,38,.55)" stroke-width="1.2" fill="none"/></svg>`;
const DANCER = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="8" r="4.4" fill="currentColor"/><path d="M20 13v11m0-9 9-6m-9 6-8 5m8 4 7 11m-7-11-7 10" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" fill="none"/></svg>';
const LOCK = '<svg class="lk" viewBox="0 0 16 16" aria-hidden="true"><path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2" stroke="currentColor" stroke-width="1.8" fill="none"/><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="currentColor"/></svg>';
export class Menu {
  private g: Game;
  private root: HTMLElement;
  private side: HTMLElement;
  private pg: Record<Tab, HTMLElement>;
  private tabs: HTMLElement;
  private chip: HTMLElement;
  private plate: HTMLElement;
  private left: HTMLElement;
  private panel: HTMLElement | null = null;
  private faces: Record<string, string>;
  private tab: Tab = 'play';
  private shelf: Shelf = 'skin';
  /** whose outfits the locker is showing, and what's being tried on */
  private sculpt = '';
  private tried = '';

  constructor(g: Game, faces: Record<string, string>) {
    this.g = g;
    this.faces = faces;
    this.root = el('div', 'menu', '', g.hud.root);
    const top = el('div', 'top', '<h1 class="sh">Kite<u>fall</u></h1>', this.root);
    this.tabs = el('nav', 'tabs', '', top);
    for (const [t, n] of [['play', 'Play'], ['locker', 'Locker'], ['pass', 'Pass']] as [Tab, string][]) {
      const b = el<HTMLButtonElement>('button', '', `${n}<i hidden></i>`, this.tabs);
      b.type = 'button';
      b.dataset.t = t;
      b.onclick = () => (g.snd.play('ui'), this.go(t));
    }
    const r = el('div', 'r', '', top);
    this.chip = el('div', 'lvl', '', r);
    const set = el<HTMLButtonElement>('button', 'ctl2', 'Controls and settings', r);
    set.type = 'button';
    set.onclick = () => this.settings(() => {}, 'Done');
    el('a', 'back', 'All games', r).setAttribute('href', 'play.html');
    const P = (t: Tab) => el('section', 'pg ' + t, '', this.root);
    this.pg = { play: P('play'), locker: P('locker'), pass: P('pass') };
    this.left = el('div', 'left', '', this.pg.play);
    this.plate = el('div', 'plate sh', '', this.pg.play);
    this.side = el('div', 'side', '', this.pg.play);
    this.sculpt = skinOf(g.cast.ids.includes(skinOf(prefs.skin).id) && g.prog.has('skin', prefs.skin) ? prefs.skin : 'juno').id;
    if (!g.prog.has('skin', prefs.skin) || !g.cast.ids.includes(skinOf(prefs.skin).id)) (prefs.skin = 'juno'), savePrefs();
    this.draw();
    this.go('play');
  }
  /** turn to a page of the lobby */
  go(t: Tab) {
    const was = this.tab;
    this.tab = t;
    for (const k of Object.keys(this.pg) as Tab[]) this.pg[k].hidden = k !== t;
    this.tabs.querySelectorAll('button').forEach((b) => (b.classList.toggle('on', b.dataset.t === t), b.setAttribute('aria-pressed', String(b.dataset.t === t))));
    // (whatever was being tried on goes back on its peg)
    if (this.tried) (this.tried = ''), this.g.setStand(prefs.skin);
    this.g.menuShift = t === 'locker' ? 0.17 : t === 'pass' ? 0 : 0;
    if (was === 'locker' && t !== 'locker') this.g.prog.seen('skin'), this.g.prog.seen('kite'), this.g.prog.seen('trail'), this.g.prog.seen('emote');
    if (t === 'locker') this.locker();
    else if (t === 'pass') this.pass();
    else this.ledger();
    this.marks();
  }
  /** the last of the sculpts have come: draw whoever was missing */
  arrived() {
    if (this.root.hidden) return;
    if (this.tab === 'locker') this.locker();
    else if (this.tab === 'pass') this.pass();
    else this.ledger();
  }
  /** a dot on a tab that has something new behind it */
  private marks() {
    const f = this.g.prog.s.fresh.length > 0;
    this.tabs.querySelectorAll('button').forEach((b) => ((b.querySelector('i') as HTMLElement).hidden = !(f && b.dataset.t === 'locker' && this.tab !== 'locker')));
  }
  private wear(skin: string) {
    prefs.skin = skin;
    savePrefs();
    this.tried = '';
    this.g.setStand(skin);
    this.g.snd.play('ui');
    this.g.net?.hello();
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
  /** what a prize looks like on a card */
  private art(r: Reward): string {
    if (r.kind === 'skin') return `<img src="${this.g.face(r.id)}" alt="">`;
    if (r.kind === 'kite') { const k = KITES[+r.id], own = this.g.cast.meta(prefs.skin).kite, c = k.c[0] ? k.c : own; return KITE(hex(c[0]), hex(c[1])); }
    if (r.kind === 'trail') { const c = TRAILS[+r.id].c, css = (q: number[]) => `rgb(${q.map((v) => Math.round(255 * Math.min(1, v / Math.max(...q)) ** 0.6)).join(' ')})`; return `<span class="trail" style="background:${c.length ? `linear-gradient(90deg, ${c.map(css).join(', ')}${c.length < 2 ? ', #fff3dc' : ''})` : 'rgba(255,243,220,.16)'}"></span>`; }
    return DANCER;
  }
  private kindOf = (r: Reward) => (r.kind === 'skin' ? (r.id.includes('~') ? TIERS[skinOf(r.id).outfit.tier].name + ' outfit' : 'Sailor') : r.kind === 'emote' ? 'Dance' : r.kind === 'kite' ? 'Kite' : 'Trail');
  /** the play page's left side: the pass so far, the day's errands, and who is standing on the quay */
  private ledger() {
    const g = this.g, p = g.prog, l = p.level, ps = p.pass, next = PASS.find((r) => r.tier === ps.tier + 1);
    this.chip.innerHTML = `<b>${l.level}</b><span>${esc(prefs.name || 'Sailor')}<small>${p.s.wins ? `${p.s.wins} ${p.s.wins === 1 ? 'win' : 'wins'}` : 'Level'}</small></span>`;
    this.left.innerHTML = '';
    const c = el<HTMLButtonElement>('button', 'card passcard', `<span class="eye">Season ${SEASON.n} · ${SEASON.name}</span><div class="row"><b>${ps.tier}</b><div><em>Pass tier ${ps.tier} of ${SEASON.tiers}</em><div class="bar"><i style="transform:scaleX(${(ps.into / ps.need).toFixed(3)})"></i></div><small>${next ? `${ps.need - ps.into} to go` : 'Every tier reached'}</small></div></div>${next ? `<div class="next"><div class="art">${this.art(next)}</div><span><small>Next, at tier ${next.tier}</small>${esc(g.nameOf(next))}</span></div>` : ''}`, this.left);
    c.type = 'button';
    c.setAttribute('aria-label', `Season pass, tier ${ps.tier} of ${SEASON.tiers}. Open the pass`);
    c.onclick = () => (g.snd.play('ui'), this.go('pass'));
    el('div', 'card errands', `<span class="eye">Today's errands</span><ul>${p.errands().map((e) => `<li class="${e.done ? 'done' : ''}"><div><span>${e.t}</span><b>${e.done ? 'Done' : `${e.did} / ${e.n}`}</b></div><div class="bar"><i style="transform:scaleX(${(e.did / e.n).toFixed(3)})"></i></div></li>`).join('')}</ul>`, this.left);
    const m = g.cast.meta(prefs.skin), o = skinOf(prefs.skin).outfit;
    this.plate.innerHTML = `<h2>${esc(m.name)}</h2><p>${esc(m.title)}${o.id ? ` · ${esc(o.name)}` : ''}</p>`;
    const ch = el<HTMLButtonElement>('button', 'ghost', 'Change sailor', this.plate);
    ch.type = 'button';
    ch.onclick = () => (g.snd.play('ui'), (this.shelf = 'skin'), this.go('locker'));
  }
  // ------------------------------------------------------------------------------- the locker
  private locker() {
    const g = this.g, p = g.prog, pg = this.pg.locker, at = pg.querySelector('.shelf')?.scrollTop ?? 0;
    pg.innerHTML = '';
    const box = el('div', 'card lock', '', pg), rail = el('div', 'rail', '', box), fresh = (k: Shelf) => p.s.fresh.some((q) => q.startsWith(k + ':'));
    const all: Record<Shelf, [string, number, number]> = {
      skin: ['Sailors', g.cast.skins.filter((q) => p.has('skin', q)).length, g.cast.skins.length], emote: ['Dances', g.dances.length, EMOTES.length],
      kite: ['Kites', KITES.filter((_, n) => p.has('kite', String(n))).length, KITES.length], trail: ['Trails', TRAILS.filter((_, n) => p.has('trail', String(n))).length, TRAILS.length],
    };
    for (const k of Object.keys(all) as Shelf[]) {
      const b = el<HTMLButtonElement>('button', k === this.shelf ? 'on' : '', `${all[k][0]}<small>${all[k][1]} of ${all[k][2]}</small>${fresh(k) ? '<i></i>' : ''}`, rail);
      b.type = 'button';
      b.onclick = () => (g.snd.play('ui'), (this.shelf = k), this.locker());
    }
    const sh = el('div', 'shelf', '', box), foot = el('div', 'foot', '', box);
    const say = (title: string, line: string, act?: [string, () => void]) => {
      foot.innerHTML = `<div><b>${esc(title)}</b><span>${esc(line)}</span></div>`;
      if (act) { const b = el<HTMLButtonElement>('button', 'pick', act[0], foot); b.type = 'button'; b.onclick = act[1]; }
    };
    /** where something comes from, for whoever hasn't got it */
    const how = (kind: Shelf, id: string): string => {
      const t = PASS.find((r) => r.kind === kind && r.id === id);
      if (t) return `Pass tier ${t.tier}`;
      const f = FEATS.find((q) => kind === 'skin' && q.skin === id);
      if (f) return `${f.t} (${Math.min(f.n, Math.floor(p.s.life[f.k] ?? 0))} of ${f.n})`;
      if (kind === 'skin') return RARE.includes(id) || /~(gilt|night)$/.test(id) ? 'Win a match, or beat a captain' : 'Hidden in sea chests and supply crates';
      const q = (kind === 'kite' ? KITES : TRAILS)[+id];
      return q ? `Level ${q.at}` : '';
    };
    const tile = (into: HTMLElement, cls: string, html: string, name: string, own: boolean, on: boolean, isNew: boolean, click: () => void) => {
      const b = el<HTMLButtonElement>('button', `tile ${cls}${own ? '' : ' no'}${on ? ' on' : ''}`, `${html}${own ? '' : LOCK}${isNew ? '<u>New</u>' : ''}`, into);
      b.type = 'button';
      b.title = name;
      b.setAttribute('aria-label', `${name}${own ? '' : ', not yet won'}${on ? ', in use' : ''}`);
      b.onclick = click;
      return b;
    };
    if (this.shelf === 'skin') {
      const look = this.tried || prefs.skin;
      // a different sailor every time: one of your own, chosen for you each match
      const rnd = this.seg('A different sailor every match', [['On', true], ['Off', false]], !!prefs.shuffle, (v: boolean) => { prefs.shuffle = v; if (v) g.roll(), (this.tried = ''), (this.sculpt = skinOf(prefs.skin).id), g.setStand(prefs.skin), g.net?.hello(); setTimeout(() => this.locker(), 0); });
      rnd.className = 'shuffle';
      sh.append(rnd);
      el('h3', '', 'Sailors', sh);
      const row = el('div', 'grid faces', '', sh);
      for (const id of g.cast.ids) {
        const own = p.has('skin', id), m = g.cast.meta(id);
        tile(row, 'face', `<img src="${g.face(id)}" alt=""><span>${esc(m.name.replace(/^(Old|Dame|King|Bosun|Admiral|Barnaby|Mercy) /, '').split(' ')[0])}</span>`, m.name, own, id === this.sculpt, p.s.fresh.some((q) => q === 'skin:' + id || q.startsWith(`skin:${id}~`)), () => {
          this.sculpt = id;
          if (own) { if (skinOf(prefs.skin).id !== id) this.wear(id); (prefs.shuffle = false), savePrefs(); this.locker(); }
          // (somebody not yet won can still be tried on, once their sculpt has come down the wire)
          else void g.cast.load(id).then(() => { if (this.tab !== 'locker' || this.sculpt !== id) return; (this.tried = id), g.setStand(id), g.snd.play('ui'); this.locker(); });
        });
      }
      if (!FIRST.includes(this.sculpt)) { const m = g.cast.meta(look), own = p.has('skin', look); say(m.name, own ? (look === prefs.skin ? `${m.title}. Wearing it now` : m.title) : `${m.title}. Trying it on. ${how('skin', look)}`); sh.scrollTop = at; return; }
      el('h3', '', `${g.cast.meta(this.sculpt).name}'s outfits`, sh);
      const outs = el('div', 'grid outs', '', sh);
      for (const o of OUTFITS) {
        const skin = o.id ? `${this.sculpt}~${o.id}` : this.sculpt, own = p.has('skin', skin);
        tile(outs, 'out', `<img src="${g.face(skin, 'bust')}" alt=""><span>${esc(o.name)}</span><em style="color:${TIERS[o.tier].css}">${TIERS[o.tier].name}</em>`, o.name, own, skin === look, p.s.fresh.includes('skin:' + skin), () => {
          if (own) this.wear(skin);
          else (this.tried = skin), g.setStand(skin), g.snd.play('ui');
          this.locker();
        });
      }
      const o = skinOf(look).outfit, own = p.has('skin', look);
      say(`${g.cast.meta(look).name}${o.id ? ', ' + o.name : ''}`, own ? (look === prefs.skin ? 'Wearing it now' : '') : `Trying it on. ${how('skin', look)}`);
    } else if (this.shelf === 'emote') {
      el('h3', '', 'Click one to see it', sh);
      const row = el('div', 'grid chips', '', sh);
      for (const e of EMOTES) {
        const own = p.has('emote', e.id);
        tile(row, 'chip', `${DANCER}<span>${esc(e.name)}</span>`, e.name, own, false, p.s.fresh.includes('emote:' + e.id), () => { g.preview(e.id); say(e.name, own ? 'On your wheel. Press the emote key in a match' : how('emote', e.id)); row.querySelectorAll('.on').forEach((q) => q.classList.remove('on')); (row.children[EMOTES.indexOf(e)] as HTMLElement).classList.add('on'); });
      }
      say('Dances', `${g.dances.length} of ${EMOTES.length} on your wheel`);
    } else {
      const kite = this.shelf === 'kite', list = kite ? KITES : TRAILS, now = kite ? p.s.kite : p.s.trail;
      el('h3', '', kite ? 'The kite you come down under' : 'What your kite leaves behind it', sh);
      const row = el('div', 'grid sw', '', sh);
      list.forEach((k, n) => {
        const own = p.has(this.shelf, String(n));
        tile(row, 'swatch', `<div class="art">${this.art({ kind: this.shelf, id: String(n) })}</div><span>${esc(k.name)}</span>`, k.name, own, n === now, p.s.fresh.includes(`${this.shelf}:${n}`), () => {
          if (!own) return say(k.name, how(this.shelf, String(n)));
          if (kite) p.s.kite = n; else p.s.trail = n;
          p.save(); g.snd.play('ui'); g.net?.hello(); this.locker();
        });
      });
      say(list[now]?.name ?? '', 'In use');
    }
    sh.scrollTop = at;
  }
  // ------------------------------------------------------------------------------- the pass
  private pass() {
    const g = this.g, p = g.prog, ps = p.pass, pg = this.pg.pass;
    pg.innerHTML = '';
    el('div', 'card head', `<span class="eye">Season ${SEASON.n}</span><h2>${SEASON.name}</h2><div class="row"><b>${ps.tier}</b><div><em>Tier ${ps.tier} of ${SEASON.tiers}</em><div class="bar"><i style="transform:scaleX(${(ps.into / ps.need).toFixed(3)})"></i></div><small>${ps.tier < SEASON.tiers ? `${ps.into} / ${ps.need} to tier ${ps.tier + 1}` : 'Every tier reached'}</small></div></div><p>Everything on the pass is won by playing: matches, eliminations, chests and the day's errands all move it along. Nothing is for sale.</p><p class="more">${g.cast.skins.length - PASS.filter((r) => r.kind === 'skin').length - FIRST.length} more sailors and outfits are out on the island: in chests, on captains, and for feats. The Locker says where.</p>`, pg);
    const say = el('div', 'tell sh', '', pg), tr = el('div', 'track', '', pg);
    for (const r of PASS) {
      const got = r.tier! <= ps.tier, b = el<HTMLButtonElement>('button', `tier ${r.kind}${got ? ' got' : ''}${r.tier === ps.tier + 1 ? ' due' : ''}`, `<b>${r.tier}</b><div class="art">${this.art(r)}</div><span>${esc(g.nameOf(r))}</span><small>${got ? 'Won' : this.kindOf(r)}</small>`, tr);
      b.type = 'button';
      b.setAttribute('aria-label', `Tier ${r.tier}: ${g.nameOf(r)}, ${this.kindOf(r)}${got ? ', won' : ''}`);
      b.onclick = () => {
        g.snd.play('ui');
        tr.querySelectorAll('.on').forEach((q) => q.classList.remove('on'));
        b.classList.add('on');
        if (r.kind === 'skin') void g.cast.load(skinOf(r.id).id).then(() => this.tab === 'pass' && ((this.tried = r.id), g.setStand(r.id)));
        else if (r.kind === 'emote') g.preview(r.id);
        say.innerHTML = `<b>${esc(g.nameOf(r))}</b>${this.kindOf(r)} · ${got ? 'yours' : `tier ${r.tier}`}`;
      };
    }
    const cur = tr.children[Math.max(0, ps.tier - 2)] as HTMLElement | undefined;
    if (cur) tr.scrollLeft = cur.offsetLeft - 8;
    // (a mouse wheel goes down; the pass goes along)
    tr.onwheel = (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) (tr.scrollLeft += e.deltaY), e.preventDefault(); };
  }
  private building = () => this.seg('Building', [['On', 0], ['Off', 1]], prefs.bare ? 1 : 0, (v: number) => (prefs.bare = !!v));
  private level = () => this.seg('Bots play like', [['New to it', 0], ['Regulars', 1], ['Experts', 2], ['A mix', 3]], prefs.level, (v) => (prefs.level = v));
  private count = () => this.seg('How many on the ferry', [['40', 40], ['60', 60], ['100', 100]], [40, 60, 100].includes(this.g.crowd()) ? this.g.crowd() : 100, (v) => (prefs.ferry = v));
  private naming(o: HTMLElement) {
    el('label', '', 'Your name', o);
    const nm = el<HTMLInputElement>('input', '', '', o);
    nm.value = prefs.name;
    nm.maxLength = 14;
    nm.placeholder = 'Sailor';
    nm.setAttribute('aria-label', 'Your name');
    nm.oninput = () => ((prefs.name = nm.value.trim()), savePrefs(), ((this.chip.querySelector('span') as HTMLElement).firstChild!.textContent = prefs.name || 'Sailor'));
    nm.onchange = () => this.g.net?.hello();
  }
  /** the right-hand side: alone, or the crew gathering on the quay */
  draw() {
    const g = this.g, n = g.net, s = this.side;
    // (somebody half way through typing isn't interrupted)
    if (n && s.contains(document.activeElement) && document.activeElement instanceof HTMLInputElement && s.dataset.k === n.code + n.crew.length + n.status) return;
    s.dataset.k = n ? n.code + n.crew.length + n.status : '';
    s.innerHTML = '';
    this.ledger();
    this.left.hidden = !!n;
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
    this.marks();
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
      (li.querySelector('i') as HTMLElement).style.backgroundImage = `url(${g.face(c.skin)})`;
    }
    if (n.crew.length < 2) el('li', 'none', '<i></i>Waiting for friends', l);
    l.classList.toggle('many', n.crew.length > 2);
    const w = el('div', 'seg', '', o);
    for (const [t, f] of [['Wave', () => g.greet(0)], ['Dance', () => g.greet(1)], ['Leave', () => g.leave()]] as [string, () => void][]) { const b = el<HTMLButtonElement>('button', '', t, w); b.type = 'button'; b.onclick = f; }
    if (n.host) {
      o.append(this.seg('Friends are', [['On my crew', 1], ['Against me', 0]], prefs.together ? 1 : 0, (v: number) => ((prefs.together = !!v), n.hello())));
      o.append(this.building());
      o.append(this.seg('Bots', [['New', 0], ['Regular', 1], ['Expert', 2], ['Mix', 3]], prefs.level, (v) => (prefs.level = v)));
      o.append(this.seg('On the ferry', [['Just us', 0], ['40', 40], ['60', 60], ['100', 100]], [0, 40, 60, 100].includes(this.g.crowd()) ? this.g.crowd() : 100, (v) => (prefs.ferry = v)));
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
    if (on) this.draw(), this.go('play');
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
    const ps = L.pass;
    el('div', 'xp pass', `<b>${ps.tier}</b><div><i style="transform:scaleX(${(ps.into / ps.need).toFixed(3)})"></i></div><span>Pass tier ${ps.tier}</span>`, p);
    if (g.won.length) el('div', 'won', g.won.slice(-5).map((q) => `<div><div class="art">${this.art(q)}</div><span>${esc(g.nameOf(q))}</span><small>${q.tier ? `Pass tier ${q.tier}` : esc(q.how ?? 'Found')}</small></div>`).join(''), p);
    const b = el<HTMLButtonElement>('button', 'cta', online ? 'To the quay' : 'Sail again', p);
    b.onclick = () => (this.close(), online ? g.quit() : g.solo());
    if (!online) {
      const q = el<HTMLButtonElement>('button', 'alt', 'Back to the quay', p);
      q.onclick = () => (this.close(), g.quit());
    }
    void this.faces;
  }
}
