import type { Game } from '../game/game';
import { CAR_SPECS } from '../entities/vehicle';
import { HOMES, rentOf } from '../game/homes';
import { carPrice, cash, type OwnedCar } from '../game/wallet';
import { inStory } from '../game/mode';
import { Apps, APP_CSS, APP_ICONS, APP_TINTS, type AppPage } from './phoneapps';

/**
 * Nico's phone (P): where the money goes. Homes, cars, kit for the jobs, what the banks are holding, and the balance.
 * The game goes on behind it: you can walk while you shop. Everything is plain page elements, built when you open it.
 */

type Page = 'top' | 'homes' | 'home' | 'cars' | 'car' | 'mine' | 'jobs' | 'kit' | 'wallet' | AppPage;

const I = {
  homes: '<path d="M4 11.5 12 4l8 7.5V20h-5.5v-5h-5v5H4z"/>',
  cars: '<path d="M3 15.5v-3l2.6-1L8 7.5h7.5l3.2 4 2.3 1v3h-2.2a2.3 2.3 0 0 1-4.5 0H9.700a2.300 2.300 0 0 1-4.500 0z"/><circle cx="7.450" cy="15.900" r="1.500"/><circle cx="16.550" cy="15.900" r="1.500"/>',
  jobs: '<path fill-rule="evenodd" d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 3.200a5.800 5.800 0 1 1 0 11.600 5.800 5.800 0 0 1 0-11.600"/><path d="M11 7.500h2v9h-2z"/><path d="M7.500 11h9v2h-9z"/>',
  kit: '<path d="M8.500 6.500V5a1.500 1.500 0 0 1 1.500-1.500h4A1.500 1.500 0 0 1 15.500 5v1.500H20V11H4V6.500zM4 12.500h6.500V14h3v-1.500H20V20H4z"/>',
  wallet: '<path d="M4 6.500h14V9h2v9.500H4zM15 12v3h5v-3z"/>',
  ...APP_ICONS,
};

const CSS = `
#sw-phone { position: fixed; right: 34px; bottom: 26px; z-index: 12; width: 344px; height: min(690px, calc(100vh - 52px)); padding: 11px; border-radius: 46px; background: #0c0e12; box-shadow: 0 0 0 2px #39404a, 0 24px 60px rgba(0,0,0,.5); transform: translateY(calc(100% + 60px)); transition: transform .28s cubic-bezier(.2,.8,.25,1), visibility 0s .28s; visibility: hidden; font-family: 'Barlow', system-ui, sans-serif; color: #2a1c22; user-select: none; cursor: default; }
#sw-phone.on { transform: none; visibility: visible; transition: transform .28s cubic-bezier(.2,.8,.25,1); }
#sw-phone .scr { position: relative; width: 100%; height: 100%; border-radius: 36px; overflow: hidden; background: #fff4ea; display: flex; flex-direction: column; }
#sw-phone .stat { flex: none; display: flex; justify-content: space-between; padding: 12px 26px 6px; font: 700 14px/1 'Barlow', sans-serif; }
#sw-phone .scr.top { background: linear-gradient(176deg, #2f2a63 0%, #b5487c 46%, #ff9a6b 76%, #ffd08a 100%); color: #fff; }
#sw-phone .body { flex: 1; overflow-y: auto; padding: 4px 16px 22px; scrollbar-width: none; }
#sw-phone .body::-webkit-scrollbar { display: none; }
#sw-phone .bal { margin: 26px 8px 30px; }
#sw-phone .bal span { font: 600 15px/1 'Barlow', sans-serif; opacity: .85; }
#sw-phone .bal b { display: block; margin-top: 6px; font: 800 46px/1 'Barlow Condensed', 'Barlow', sans-serif; letter-spacing: -.01em; font-variant-numeric: tabular-nums; }
#sw-phone .apps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px 8px; }
#sw-phone .apps button { all: unset; cursor: pointer; text-align: center; font: 600 14px/1 'Barlow', sans-serif; color: #fff; }
#sw-phone .apps i { display: grid; place-items: center; width: 66px; height: 66px; margin: 0 auto 8px; border-radius: 19px; transition: transform .12s; }
#sw-phone .apps button:hover i { transform: scale(1.06); }
#sw-phone .apps button:active i { transform: scale(.95); }
#sw-phone .apps svg { width: 38px; height: 38px; fill: #fff; }
#sw-phone .note { margin: 30px 2px 0; padding: 14px 16px; border-radius: 20px; background: rgba(30,12,36,.42); font: 500 15px/1.4 'Barlow', sans-serif; cursor: pointer; }
#sw-phone .note b { display: block; font-weight: 800; }
#sw-phone .nav { flex: none; display: flex; align-items: center; gap: 4px; padding: 8px 16px 10px; }
#sw-phone .nav button { all: unset; cursor: pointer; width: 34px; height: 34px; display: grid; place-items: center; margin-left: -8px; border-radius: 50%; }
#sw-phone .nav button:hover { background: rgba(90,30,50,.09); }
#sw-phone .nav svg { width: 20px; height: 20px; fill: none; stroke: #2a1c22; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
#sw-phone .nav h2 { flex: 1; margin: 0; font: 800 25px/1 'Barlow', sans-serif; letter-spacing: -.015em; }
#sw-phone .nav em { font: 800 17px/1 'Barlow Condensed', sans-serif; color: #17774a; font-variant-numeric: tabular-nums; }
#sw-phone .card { display: block; width: 100%; box-sizing: border-box; margin: 0 0 14px; padding: 0; border: 0; border-radius: 20px; background: #fff; overflow: hidden; text-align: left; color: inherit; font: inherit; box-shadow: 0 1px 2px rgba(90,30,50,.1), 0 6px 18px rgba(90,30,50,.07); }
#sw-phone button.card { cursor: pointer; transition: transform .12s; }
#sw-phone button.card:hover { transform: translateY(-2px); }
#sw-phone .card img { display: block; width: 100%; height: 138px; object-fit: cover; background: #ecdfd4; }
#sw-phone .card.car img { height: 148px; }
#sw-phone .card .t { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; padding: 12px 15px 0; font: 800 18px/1.15 'Barlow', sans-serif; }
#sw-phone .card .t span { font: 800 19px/1 'Barlow Condensed', sans-serif; color: #17774a; white-space: nowrap; font-variant-numeric: tabular-nums; }
#sw-phone .card .s { padding: 4px 15px 13px; font: 500 14px/1.4 'Barlow', sans-serif; color: #7a5f67; }
#sw-phone .short .t span { color: #b0455a; }
#sw-phone .big { width: 100%; margin-top: 8px; padding: 15px; border: 0; border-radius: 16px; background: #d6335c; color: #fff; font: 800 17px/1 'Barlow', sans-serif; cursor: pointer; transition: transform .1s, background .12s; }
#sw-phone .big:hover { background: #bd2449; }
#sw-phone .big:active { transform: scale(.98); }
#sw-phone .big.two { background: #f3dfd3; color: #5a2438; }
#sw-phone .big.two:hover { background: #ecd1c2; }
#sw-phone .big[disabled] { background: #eadfd8; color: #9a858b; cursor: default; transform: none; }
#sw-phone .hero { display: block; width: calc(100% + 32px); height: 200px; margin: 0 -16px 14px; object-fit: cover; background: #ecdfd4; }
#sw-phone .hero.car { height: 178px; }
#sw-phone h3 { margin: 0 0 4px; font: 800 24px/1.1 'Barlow', sans-serif; letter-spacing: -.01em; }
#sw-phone p { margin: 0 0 14px; font: 500 15px/1.45 'Barlow', sans-serif; color: #6d535b; }
#sw-phone .row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 11px 0; border-top: 1px solid #f0ddd1; font: 500 15px/1.3 'Barlow', sans-serif; color: #6d535b; }
#sw-phone .row b { font-weight: 800; color: #2a1c22; text-align: right; font-variant-numeric: tabular-nums; }
#sw-phone .sw { display: flex; gap: 10px; margin: 2px 0 14px; }
#sw-phone .sw button { all: unset; cursor: pointer; width: 34px; height: 34px; border-radius: 50%; box-shadow: inset 0 0 0 1px rgba(0,0,0,.18); }
#sw-phone .sw button.on { outline: 3px solid #d6335c; outline-offset: 2px; }
#sw-phone .tabs { display: flex; gap: 4px; margin: 0 0 14px; padding: 4px; border-radius: 14px; background: #f3dfd3; }
#sw-phone .tabs button { all: unset; flex: 1; cursor: pointer; padding: 9px 0; border-radius: 11px; text-align: center; font: 700 15px/1 'Barlow', sans-serif; color: #7a4d5a; }
#sw-phone .tabs button.on { background: #fff; color: #2a1c22; box-shadow: 0 1px 4px rgba(90,30,50,.14); }
#sw-phone .duo { display: flex; gap: 8px; padding: 0 12px 13px; }
#sw-phone .duo .big { margin: 0; padding: 11px 6px; font-size: 15px; border-radius: 12px; }
#sw-phone .msg { position: absolute; left: 12px; right: 12px; top: 38px; padding: 13px 16px; border-radius: 16px; background: #2a1c22; color: #fff; font: 600 15px/1.35 'Barlow', sans-serif; transform: translateY(-130px); transition: transform .22s; pointer-events: none; }
#sw-phone .msg.on { transform: none; }
#sw-phone .tag { display: inline-block; margin-left: 6px; padding: 3px 8px; border-radius: 8px; background: #ffe0a3; color: #6a4200; font: 800 12px/1 'Barlow', sans-serif; vertical-align: 3px; }
body.sw-phoning #hud .banner { right: 390px; }
body.sw-phoning #hud .banner .big { font-size: clamp(38px, 5vw, 72px); }
body.sw-phoning #hud .help { display: none; }
@media (prefers-reduced-motion: reduce) { #sw-phone, #sw-phone * { transition: none !important; } }
@media (max-height: 560px) { #sw-phone .bal { margin: 12px 8px 16px; } #sw-phone .apps { gap: 12px 8px; } #sw-phone .note { margin-top: 14px; } }
`;

const TINTS: Record<string, string> = { homes: '#1f9d8b', cars: '#e0484f', jobs: '#7a4be0', kit: '#e88a1a', wallet: '#1f8a54', ...APP_TINTS };
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

export class Phone {
  open = false;
  /** how long it has been out */
  age = 0;
  private el: HTMLDivElement;
  private scr: HTMLDivElement;
  private page: Page = 'top';
  private arg = '';
  private paint = 0;
  private msgT = 0;
  private said = '';
  private stale = 0;
  private drawn = '';
  /** open on purpose: not the moment to take the mouse back */
  onClose: (() => void) | null = null;

  constructor(private g: Game) {
    const css = document.createElement('style');
    css.textContent = CSS + APP_CSS + '#sw-phone.table { right: calc(50% - 172px); bottom: 18px; } #sw-phone.table .nav button[data-do=back] { visibility: hidden; }';
    document.head.appendChild(css);
    this.el = document.createElement('div');
    this.el.id = 'sw-phone';
    this.el.innerHTML = '<div class="scr"></div>';
    this.scr = this.el.firstChild as HTMLDivElement;
    document.body.appendChild(this.el);
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('[data-do]');
      if (b && !(b as HTMLButtonElement).disabled) this.act(b.dataset.do!, b.dataset.id ?? '');
    });
    // (the wheel is the phone's while the pointer is on it)
    this.el.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
    this.apps = new Apps(g, { spend: (n) => this.spend(n), tell: (s, secs) => this.tell(s, secs), go: (p, a = '') => this.goto(p as Page, a), close: () => this.close() });
  }
  private apps: Apps;
  private anim = -1;
  private goto(p: Page, a = '') {
    this.page = p;
    this.arg = a;
    this.paint = 0;
    this.said = '';
    this.msgT = 0;
    this.g.audio.gun('click', 0.35);
    this.draw(true);
  }

  show(page: Page = 'top', arg = '') {
    this.page = page;
    this.arg = arg;
    this.paint = 0;
    this.open = true;
    this.age = 0;
    this.said = '';
    document.exitPointerLock?.();
    this.draw(true);
    this.el.classList.add('on');
    document.body.classList.add('sw-phoning');
    this.g.audio.gun('click', 0.5);
  }
  /** sat down at a casino table: the phone becomes the table (null: get up) */
  table(game: 'bj' | 'roulette' | 'slots' | null, max = 50000, label = '') {
    if (!game) {
      this.apps.lock = null;
      this.el.classList.remove('table');
      this.close();
      return;
    }
    this.apps.game = game;
    this.apps.lock = { max, label };
    this.el.classList.add('table');
    this.show('casino');
  }
  close() {
    if (!this.open) return;
    this.open = false;
    if (this.apps.lock) {
      this.apps.lock = null;
      this.el.classList.remove('table');
      if (this.g.casinos) this.g.casinos.playing = null;
    }
    this.el.classList.remove('on');
    document.body.classList.remove('sw-phoning');
    this.onClose?.();
  }
  toggle() {
    if (this.open) this.close();
    else this.show();
  }

  /** the figures on it move on by themselves */
  update(dt: number) {
    if (!this.open) return;
    this.age += dt;
    if (this.msgT > 0 && (this.msgT -= dt) <= 0) this.scr.querySelector('.msg')?.classList.remove('on');
    if ((this.stale -= dt) <= 0) this.draw();
  }

  private tell(s: string, secs = 3.2) {
    this.said = s;
    this.msgT = secs;
    const m = this.scr.querySelector('.msg');
    if (m) {
      m.textContent = s;
      m.classList.add('on');
    }
  }

  /** the money, if it's there; says so if not */
  private spend(n: number): boolean {
    const g = this.g;
    if (g.money < n) {
      this.tell(`You’re ${cash(n - g.money)} short.${g.banks.job ? '' : ' The banks are open.'}`);
      g.audio.burst('thud', 0.4);
      return false;
    }
    g.money -= n;
    g.wallet.stats.spent += n;
    g.wallet.save();
    g.saveNow();
    g.audio.burst('cash');
    return true;
  }

  // ------------------------------------------------------------------- what the buttons do
  private act(what: string, id: string) {
    const g = this.g, w = g.wallet;
    const go = (p: Page, a = '') => {
      this.page = p;
      this.arg = a;
      this.paint = 0;
      this.said = '';
      this.msgT = 0;
      g.audio.gun('click', 0.35);
      this.draw(true);
    };
    switch (what) {
      case 'go':
        return go(id as Page);
      case 'home':
      case 'car':
        return go(what, id);
      case 'back':
        return go(this.page === 'home' ? 'homes' : this.page === 'car' ? 'cars' : this.page === 'front' ? 'biz' : this.page === 'stock' ? 'market' : 'top');
      case 'close':
        return this.close();
      case 'buy-home': {
        const h = HOMES.find((q) => q.id === id)!;
        if (w.homes.includes(id) || !this.spend(h.price)) return;
        w.homes.push(id);
        w.save();
        g.extras.waypoint = { ...g.homes.place(id).door };
        g.hud.banner('SOLD', `${h.name} is yours`, '#7dffb0', 4);
        this.tell('The keys are yours. The way there is on your radar.', 5);
        break;
      }
      case 'way-home':
        g.extras.waypoint = { ...g.homes.place(id).door };
        this.tell('On your radar.');
        break;
      case 'cab': {
        if (g.police.level > 0 || g.banks.bag > 0) return this.tell('No driver will take you with the police about.');
        if (g.missions.active || g.extras.racing) return this.tell('Not in the middle of a job.');
        if (g.homes.inside) return this.tell('You’re already home.');
        if (g.health <= 0 || g.jets.flying || g.extras.ride || !this.spend(40)) return;
        this.close();
        g.cab(g.homes.place(id).door);
        return;
      }
      case 'paint':
        this.paint = +id;
        break;
      case 'buy-car': {
        const s = CAR_SPECS[id], c: OwnedCar = { type: id, paint: s.paints[this.paint] ?? s.paints[0] };
        if (!this.spend(carPrice(id, s))) return;
        w.cars.push(c);
        w.save();
        const said = g.valet.bring(c);
        go('mine');
        this.tell(said ? `Yours. ${said}` : 'Yours. Ask for it when you’re by a road.', 5);
        g.hud.banner('NEW WHEELS', s.name, '#ffd166', 3);
        return;
      }
      case 'bring': {
        const c = w.cars[+id];
        if (!c) return;
        this.tell(g.valet.bring(c) ?? 'There’s no road near enough to bring it to.', 4);
        break;
      }
      case 'sell': {
        const c = w.cars[+id];
        if (!c) return;
        if (g.inCar && g.valet.isOut(c) && g.inCar.type === c.type) return this.tell('Get out of it first.');
        const n = Math.round(carPrice(c.type, CAR_SPECS[c.type]) * 0.6);
        g.valet.sold(c);
        w.cars.splice(+id, 1);
        w.save();
        g.pay(n);
        this.tell(`Sold for ${cash(n)}.`);
        break;
      }
      case 'plan-bank': {
        if (g.police.level > 0) return this.tell('Lose the police first.');
        if (g.missions.active || g.extras.racing || g.banks.job) return this.tell('Not in the middle of a job.');
        if (g.health <= 0 || g.jets.flying || g.homes.inside) return this.tell('Get somewhere quiet first.');
        this.close();
        g.banks.openBoard(g.banks.branches.find((q) => q.id === id)!);
        return;
      }
      case 'way-bank': {
        const b = g.banks.branches.find((q) => q.id === id)!;
        g.extras.waypoint = { ...g.banks.front(b) };
        this.tell('On your radar.');
        break;
      }
      case 'way-guns': {
        const s = g.shop.nearest(g.player.pos.x, g.player.pos.z);
        g.extras.waypoint = { x: s.x, z: s.z };
        this.tell('On your radar.');
        break;
      }
      case 'kit': {
        const k = this.kit().find((q) => q.id === id);
        if (!k || k.had || !this.spend(k.price)) return;
        k.buy();
        w.save();
        this.tell(k.done);
        break;
      }
      default:
        if (this.apps.act(what, id)) return;
    }
    this.draw(true);
  }

  private kit() {
    const g = this.g, w = g.wallet, lv = g.police.level, yard = g.fronts.perk('yard'), tower = g.fronts.perk('tower');
    const half = (n: number) => (yard ? Math.round(n / 2) : n);
    return [
      { id: 'drill', name: 'Thermal drill', price: 12000, s: 'Set it on the strongroom door and it goes through by itself in 20 seconds. Yours to keep.', had: w.gear.drill ? 'In the bag' : '', done: 'Press G at the strongroom door.', buy: () => (w.gear.drill = true) },
      { id: 'bag', name: 'The big bag', price: 18000, s: `Holds ${cash(220000)} in place of ${cash(60000)}. Yours to keep.`, had: w.gear.bag ? 'Yours' : '', done: 'That should hold it.', buy: () => (w.gear.bag = true) },
      { id: 'insider', name: 'A man inside', price: tower ? 3000 : 6000, s: 'Sits on the alarm for 45 seconds. One job.', had: w.gear.insider > 0 ? 'Waiting for you' : '', done: 'He’ll know you when he sees you.', buy: () => (w.gear.insider = 1) },
      { id: 'vest', name: 'Body armour', price: yard ? 400 : 800, s: 'Stops most of it, for a while.', had: g.armour >= 100 ? 'Wearing it' : '', done: 'Strapped in.', buy: () => (g.armour = 100) },
      { id: 'medic', name: 'Back-seat doctor', price: yard ? 200 : 400, s: 'No forms, no questions.', had: g.health >= 100 ? 'You’re fine' : '', done: 'Good as new.', buy: () => (g.health = 100) },
      { id: 'ammo', name: 'Ammo, the lot', price: half(inStory() ? 350 * Math.max(1, [...g.arsenal.owned].filter((id) => id !== 'fists').length) : 1500), s: 'Every gun you carry, filled up.', had: '', done: 'Loaded.', buy: () => g.arsenal.refill() },
      { id: 'lawyer', name: 'A very good lawyer', price: (tower ? 2000 : 4000) * Math.max(1, lv), s: lv ? `Makes ${lv === 1 ? 'a badge' : `${lv} badges`} go away. Now.` : 'For when there are badges to lose.', had: lv ? '' : 'Nobody’s after you', done: 'It was all a misunderstanding.', buy: () => g.police.clear() },
    ];
  }

  // ------------------------------------------------------------------- the pages
  private img(kind: 'homes' | 'cars', id: string, cls = '') {
    return `<img ${cls ? `class="${cls}"` : ''} src="saltwater/ui/${kind}/${id}.webp" alt="" loading="lazy" draggable="false" onerror="this.style.visibility='hidden'">`;
  }
  private draw(now = false) {
    this.stale = 0.5;
    const g = this.g, w = g.wallet, m = g.money;
    const page = this.page;
    const nav = (t: string) => `<div class="nav"><button data-do="back" aria-label="Back"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><h2>${t}</h2><em>${cash(m)}</em></div>`;
    const short = (n: number) => (m < n ? ' short' : '');
    let h = '';
    if (page === 'top') {
      const b = g.banks.branches[g.banks.hot];
      const app = (id: Page, t: string) => `<button data-do="go" data-id="${id}"><i style="background:${TINTS[id === 'mine' ? 'cars' : id]}"><svg viewBox="0 0 24 24">${I[id as keyof typeof I]}</svg></i>${t}</button>`;
      const f = g.fronts, paid = f.paidIn;
      f.paidIn = 0;
      const biz = f.hit ? `<div class="note" data-do="go" data-id="biz"><b>${f.spec(f.hit.id).name}</b>The Marlin crew are leaning on it. ${Math.ceil(f.hit.t)} seconds.</div>` : paid ? `<div class="note" data-do="go" data-id="biz"><b>+${cash(paid)} from your managers</b>Paid into your account.</div>` : f.tills >= 1 ? `<div class="note" data-do="go" data-id="biz"><b>${cash(f.tills)} in your tills</b>Take it at the door when you pass.</div>` : '';
      const note = biz || (g.banks.bag > 0 ? `<div class="note"><b>${cash(g.banks.bag)} in the bag</b>Lose the police and it’s yours.</div>` : w.rent > 0 ? `<div class="note" data-do="go" data-id="homes"><b>${cash(w.rent)} in rent</b>It’s on the table at home.</div>` : b ? `<div class="note" data-do="go" data-id="jobs"><b>Teo</b>${b.name} just had a delivery. Half as much again in there today.</div>` : '');
      h = `<div class="body"><div class="bal"><span>Cash</span><b>${cash(m)}</b></div><div class="apps">${app('homes', 'Homes')}${app('cars', 'Cars')}${app('jobs', 'Banks')}${app('kit', 'Kit')}${app('biz', 'Business')}${app('market', 'Market')}${app('casino', 'Casino')}${app('contracts', 'Contracts')}${app('wallet', 'Wallet')}</div>${note}</div>`;
    } else if (page === 'homes') {
      const list = [...HOMES].sort((a, b) => +w.homes.includes(b.id) - +w.homes.includes(a.id));
      h = nav('Homes') + `<div class="body">${list.map((q) => { const own = w.homes.includes(q.id); return `<button class="card${own ? '' : short(q.price)}" data-do="home" data-id="${q.id}">${this.img('homes', q.id)}<div class="t">${q.name}<span>${own ? 'Yours' : cash(q.price)}</span></div><div class="s">${q.area} · brings in ${cash(rentOf(q))} a minute</div></button>`; }).join('')}</div>`;
    } else if (page === 'home') {
      const q = HOMES.find((x) => x.id === this.arg)!, own = w.homes.includes(q.id);
      h = nav('') + `<div class="body">${this.img('homes', q.id, 'hero')}<h3>${q.name}</h3><p>${q.blurb}</p><div class="row">Where<b>${q.area}</b></div><div class="row">Rent it brings in<b>${cash(rentOf(q))} a minute</b></div><div class="row">If you go down<b>You wake here, no bill</b></div>${own ? `<button class="big" data-do="cab" data-id="${q.id}">Cab home · $40</button><button class="big two" data-do="way-home" data-id="${q.id}">Show me the way</button>` : `<div class="row">Price<b>${cash(q.price)}</b></div><button class="big" data-do="buy-home" data-id="${q.id}" ${m < q.price ? 'disabled' : ''}>${m < q.price ? `${cash(q.price - m)} short` : 'Buy it'}</button><button class="big two" data-do="way-home" data-id="${q.id}">Go and look at it</button>`}</div>`;
    } else if (page === 'cars' || page === 'mine') {
      const tabs = `<div class="tabs"><button class="${page === 'cars' ? 'on' : ''}" data-do="go" data-id="cars">For sale</button><button class="${page === 'mine' ? 'on' : ''}" data-do="go" data-id="mine">Yours${w.cars.length ? ` · ${w.cars.length}` : ''}</button></div>`;
      const list = Object.keys(CAR_SPECS).filter((t) => g.d.cars.objects.has(t)).map((t) => ({ t, p: carPrice(t, CAR_SPECS[t]) })).sort((a, b) => a.p - b.p);
      h = nav('Cars') + `<div class="body">${tabs}${page === 'cars'
        ? list.map(({ t, p }) => `<button class="card car${short(p)}" data-do="car" data-id="${t}">${this.img('cars', t)}<div class="t">${CAR_SPECS[t].name}<span>${cash(p)}</span></div><div class="s">${Math.round(CAR_SPECS[t].vmax * 2.237)} mph · 0 to 60 in ${(26.8 / CAR_SPECS[t].accel + 0.2).toFixed(1)} s</div></button>`).join('')
        : w.cars.length
          ? w.cars.map((c, i) => (CAR_SPECS[c.type] ? `<div class="card car">${this.img('cars', c.type)}<div class="t"><div><i style="display:inline-block;width:14px;height:14px;border-radius:50%;margin-right:7px;vertical-align:-1px;background:${hex(c.paint)};box-shadow:inset 0 0 0 1px rgba(0,0,0,.2)"></i>${CAR_SPECS[c.type].name}</div></div><div class="s">${g.valet.isOut(c) ? 'Out on the street' : 'In the garage'}</div><div class="duo"><button class="big" data-do="bring" data-id="${i}">Bring it round</button><button class="big two" data-do="sell" data-id="${i}">Sell ${cash(carPrice(c.type, CAR_SPECS[c.type]) * 0.6)}</button></div></div>` : '')).join('')
          : '<p style="padding:30px 12px;text-align:center">Nothing in the garage yet. Anything you buy is kept here, and comes to the kerb when you ask.</p>'}</div>`;
    } else if (page === 'car') {
      const t = this.arg, s = CAR_SPECS[t], p = carPrice(t, s);
      h = nav('') + `<div class="body">${this.img('cars', t, 'hero car')}<h3>${s.name}</h3><div class="sw" role="group" aria-label="Colour">${s.paints.map((c, i) => `<button class="${i === this.paint ? 'on' : ''}" style="background:${hex(c)}" data-do="paint" data-id="${i}" aria-label="Colour ${i + 1}"></button>`).join('')}</div><div class="row">Top speed<b>${Math.round(s.vmax * 2.237)} mph</b></div><div class="row">0 to 60<b>${(26.8 / s.accel + 0.2).toFixed(1)} s</b></div><div class="row">Grip<b>${s.grip >= 10.5 ? 'Glued down' : s.grip >= 8.5 ? 'Very good' : s.grip >= 7 ? 'Good' : 'Easy does it'}</b></div><div class="row">Price<b>${cash(p)}</b></div><button class="big" data-do="buy-car" data-id="${t}" ${m < p ? 'disabled' : ''}>${m < p ? `${cash(p - m)} short` : 'Buy it, bring it here'}</button></div>`;
    } else if (page === 'jobs') {
      const P = g.player.pos;
      h = nav('Banks') + `<div class="body"><p>Pick a bank and plan it: how you get in, and who comes with you.</p>${g.banks.branches.map((b, i) => { const c = g.banks.closedFor(b), d = Math.hypot(b.x - P.x, b.z - P.z); return `<div class="card"><div class="t"><div>${b.name}${i === g.banks.hot && c <= 0 ? '<b class="tag">Full today</b>' : ''}</div><span>${c > 0 ? '' : cash(g.banks.worth(b))}</span></div><div class="s">${c > 0 ? `Closed for repairs, ${Math.ceil(c / 60)} min` : `${(d / 1609).toFixed(1)} miles away`}</div><div class="duo">${c > 0 ? '' : `<button class="big" data-do="plan-bank" data-id="${b.id}">Plan it</button>`}<button class="big two" data-do="way-bank" data-id="${b.id}">The way</button></div></div>`; }).join('')}</div>`;
    } else if (page === 'biz' || page === 'front' || page === 'market' || page === 'stock' || page === 'casino' || page === 'contracts') {
      h = this.apps.page(page, this.arg, nav, short);
    } else if (page === 'kit') {
      const gs = g.shop.nearest(g.player.pos.x, g.player.pos.z), gd = Math.hypot(gs.x - g.player.pos.x, gs.z - g.player.pos.z);
      h = nav('Kit') + `<div class="body"><div class="card"><div class="t">${gs.name}</div><div class="s">Guns, suppressors, scopes and the rest. ${(gd / 1609).toFixed(1)} miles away.</div><div class="duo"><button class="big" data-do="way-guns">The way</button></div></div>${this.kit().map((k) => `<div class="card${k.had ? '' : short(k.price)}"><div class="t">${k.name}<span>${k.had ? '' : cash(k.price)}</span></div><div class="s">${k.s}</div><div class="duo"><button class="big${k.had ? ' two' : ''}" data-do="kit" data-id="${k.id}" ${k.had || m < k.price ? 'disabled' : ''}>${k.had || (m < k.price ? `${cash(k.price - m)} short` : 'Buy')}</button></div></div>`).join('')}</div>`;
    } else {
      const s = w.stats, worth = w.homes.reduce((a, id) => a + (HOMES.find((q) => q.id === id)?.price ?? 0), 0) + w.cars.reduce((a, c) => a + (CAR_SPECS[c.type] ? carPrice(c.type, CAR_SPECS[c.type]) : 0), 0) + g.fronts.worth + this.apps.sharesWorth;
      h = nav('Wallet') + `<div class="body"><div class="bal" style="margin:14px 0 20px"><span>Everything you have</span><b>${cash(m + worth)}</b></div><div class="row">Cash<b>${cash(m)}</b></div><div class="row">Homes and cars<b>${cash(worth - g.fronts.worth - this.apps.sharesWorth)}</b></div><div class="row">Businesses<b>${cash(g.fronts.worth)}</b></div><div class="row">Shares<b>${cash(this.apps.sharesWorth)}</b></div><div class="row">Waiting in the tills<b>${cash(g.fronts.tills)}</b></div><div class="row">Rent waiting at home<b>${cash(w.rent)}</b></div><div class="row">Banks robbed<b>${s.jobs}</b></div><div class="row">Biggest job<b>${cash(s.best)}</b></div><div class="row">Ghost jobs, nobody saw<b>${s.ghosts}</b></div><div class="row">Taken from banks<b>${cash(s.taken)}</b></div><div class="row">Spent<b>${cash(s.spent)}</b></div><div class="row">At the Lucky Pelican<b>${s.casino >= 0 ? '+' : '-'}${cash(Math.abs(s.casino))}</b></div></div>`;
    }
    const html = `<div class="stat"><span>${g.d.sky.hourLabel}</span><span>Coral 5G</span></div>${h}<div class="msg${this.msgT > 0 ? ' on' : ''}">${this.said}</div>`;
    // (only when something on it has changed, and never under a finger: the list keeps its place)
    if (html === this.drawn) return;
    if (!now && this.el.matches(':active')) return;
    const same = this.last === page + this.arg, at = same ? (this.scr.querySelector('.body')?.scrollTop ?? 0) : 0;
    this.last = page + this.arg;
    this.drawn = html;
    this.scr.className = 'scr' + (page === 'top' ? ' top' : '');
    this.scr.innerHTML = html;
    if (at) this.scr.querySelector('.body')!.scrollTop = at;
    // (a redraw for the clock doesn't deal the cards again)
    if (this.anim === this.apps.animKey) this.scr.querySelectorAll<HTMLElement>('.card2, .ball, .reels div').forEach((e) => (e.style.animation = 'none'));
    this.anim = this.apps.animKey;
  }
  private last = '';
}
