import { el, esc } from './hud.ts';
import { prefs, savePrefs, type Game } from './game.ts';
import type { Actor } from './match.ts';

/** The quayside: choose a sailor, gather friends, set off; and the panels for pausing and for the end. */
const KEYS: [string, string[]][] = [
  ['Move', ['W', 'A', 'S', 'D']], ['Sprint', ['Shift']], ['Jump, climb, open kite', ['Space']], ['Crouch, slide', ['C']],
  ['Fire, swing, build', ['Left click']], ['Aim', ['Right click']], ['Reload', ['R']], ['Take, open', ['E']],
  ['Carry', ['1', '–', '6']], ['Drop', ['G']], ['Wall, floor', ['Q', 'X']], ['Ramp, roof', ['Z', 'V']],
  ['Change material', ['Right click']], ['Turn a ramp', ['T']], ['Edit your wall', ['F']], ['Chart', ['M']], ['Emotes', ['B']], ['Pause', ['Esc']],
];
export class Menu {
  private g: Game;
  private root: HTMLElement;
  private who: HTMLElement;
  private side: HTMLElement;
  private panel: HTMLElement | null = null;
  private faces: Record<string, string>;

  constructor(g: Game, faces: Record<string, string>) {
    this.g = g;
    this.faces = faces;
    this.root = el('div', 'menu', '', g.hud.root);
    el('div', 'mark1 sh', '<h1>Kite<u>fall</u></h1><div class="sub">Forty sailors leap from the sky-ferry. The last one standing keeps their kite.</div>', this.root);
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
  /** the right-hand side: alone, or the crew waiting on the quay */
  draw() {
    const g = this.g, n = g.net, s = this.side;
    s.innerHTML = '';
    const o = el('div', 'opts', '', s);
    if (!n || n.host) {
      o.append(this.seg('Other sailors are', [['Landlubbers', 0], ['Able', 1], ['Old salts', 2]], prefs.level, (v) => (prefs.level = v)));
      o.append(this.seg('How many on the ferry', [['20', 20], ['30', 30], ['40', 40]], prefs.crew, (v) => (prefs.crew = v)));
    }
    el('label', '', 'Your name', o);
    const nm = el<HTMLInputElement>('input', '', '', o);
    nm.value = prefs.name;
    nm.maxLength = 14;
    nm.placeholder = 'Sailor';
    nm.setAttribute('aria-label', 'Your name');
    nm.oninput = () => ((prefs.name = nm.value.trim()), savePrefs());
    nm.onchange = () => g.net?.hello();
    nm.style.marginBottom = '.8em';
    if (n) {
      el('label', '', n.code ? `Crew code <b style="font-size:1.5em;letter-spacing:.08em">${n.code}</b>` : 'Finding the crew', o);
      el('div', 'crew', n.status ? esc(n.status) : n.crew.map((c) => esc(c.name)).join('<br>'), o);
      const l = el<HTMLButtonElement>('button', '', 'Leave the crew', el('div', 'seg', '', o));
      l.onclick = () => g.leave();
    } else {
      el('label', '', 'Sail with friends', o);
      const r = el('div', 'seg', '', o), c = el<HTMLButtonElement>('button', '', 'Start a crew', r);
      c.onclick = () => g.host();
      const i = el<HTMLInputElement>('input', '', '', r);
      i.placeholder = 'Code';
      i.maxLength = 4;
      i.style.cssText = 'flex:1;min-width:0;text-transform:uppercase;text-align:center';
      i.setAttribute('aria-label', 'Crew code');
      const j = el<HTMLButtonElement>('button', '', 'Join', r);
      const go = () => i.value.trim().length === 4 && g.join(i.value.trim().toUpperCase());
      j.onclick = go;
      i.onkeydown = (e) => e.key === 'Enter' && go();
    }
    const b = el<HTMLButtonElement>('button', 'cta', n && !n.host ? 'Waiting' : 'Set sail', s);
    b.type = 'button';
    b.disabled = !!n && !n.host;
    b.onclick = () => {
      g.snd.start();
      if (n) n.launch();
      else g.solo();
    };
    const k = el<HTMLButtonElement>('button', '', 'Controls and settings', s);
    k.style.cssText = 'display:block;margin:.9em auto 0;background:none;border:0;cursor:pointer;font-size:1.2em;text-decoration:underline;text-underline-offset:.2em';
    k.onclick = () => this.settings(() => {}, 'Done');
  }
  show(on: boolean) {
    this.root.hidden = !on;
    this.close();
    if (on) this.draw();
  }
  close() {
    this.panel?.remove();
    this.panel = null;
  }
  private settings(done: () => void, label: string, leave = false) {
    this.close();
    const g = this.g, p = (this.panel = el('div', 'panel', '', g.hud.root)), b = el('div', 'in', `<h2>${leave ? 'Becalmed' : 'Controls'}</h2>`, p);
    el('div', 'keys', KEYS.map(([n, k]) => `<div><span>${n}</span><span>${k.map((q) => (q === '–' ? ' – ' : `<span class="key">${q}</span>`)).join('')}</span></div>`).join(''), b);
    const range = (n: string, v: number, lo: number, hi: number, f: (v: number) => void) => {
      const l = el('label', '', n, b), r = el<HTMLInputElement>('input', '', '', l);
      r.type = 'range';
      r.min = String(lo);
      r.max = String(hi);
      r.step = '0.01';
      r.value = String(v);
      r.oninput = () => (f(+r.value), savePrefs());
    };
    range('Look speed', prefs.sens, 0.2, 3, (v) => (prefs.sens = v));
    range('Sound', prefs.sfx, 0, 1, (v) => ((prefs.sfx = g.snd.vol.sfx = v), g.snd.levels()));
    range('Music', prefs.music, 0, 1, (v) => ((prefs.music = g.snd.vol.music = v), g.snd.levels()));
    const d = el<HTMLButtonElement>('button', 'cta', label, b);
    d.onclick = () => (this.close(), done());
    if (leave) {
      const l = el<HTMLButtonElement>('button', 'alt', 'Back to the quay', b);
      l.onclick = () => (this.close(), g.quit());
    }
    d.focus();
  }
  pause(on: boolean) {
    if (on) this.settings(() => this.g.pause(false), 'Carry on', true);
    else this.close();
  }
  end(me: Actor, of: number, won: boolean, online: boolean) {
    this.close();
    const g = this.g, p = (this.panel = el('div', 'end sh', '', g.hud.root));
    el('h2', '', won ? 'Last kite flying' : `${me.place}${['th', 'st', 'nd', 'rd'][me.place % 100 > 10 && me.place % 100 < 14 ? 0 : me.place % 10 < 4 ? me.place % 10 : 0]} of ${of}`, p);
    el('p', '', won ? 'The island is yours until the next ferry.' : 'Your kite has carried you safely home.', p);
    el('div', 'st', `<div><b>${me.kills}</b><span>sent home</span></div><div><b>${Math.round(me.dealt)}</b><span>damage</span></div><div><b>${Math.floor((g.m?.t ?? 0) / 60)}:${String(Math.floor((g.m?.t ?? 0) % 60)).padStart(2, '0')}</b><span>ashore</span></div>`, p);
    const b = el<HTMLButtonElement>('button', 'cta', online ? 'To the quay' : 'Sail again', p);
    b.onclick = () => (this.close(), online ? g.quit() : g.solo());
    if (!online) {
      const q = el<HTMLButtonElement>('button', 'alt', 'Back to the quay', p);
      q.onclick = () => (this.close(), g.quit());
    }
    void this.faces;
  }
}
