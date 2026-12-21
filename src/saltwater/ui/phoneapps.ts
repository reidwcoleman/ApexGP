import type { Game } from '../game/game';
import { FRONTS, UPS, upPrice, type UpId } from '../game/fronts';
import { STOCKS } from '../game/market';
import { cash } from '../game/wallet';
import { CREWS, TURFS } from '../game/gangs';

/**
 * The phone's newer apps: Business (fronts.ts), Market (market.ts) and the Lucky Pelican casino (blackjack, roulette,
 * slots). Pages come back as HTML for phone.ts to show; the buttons come back through act().
 */

export type AppPage = 'biz' | 'front' | 'market' | 'stock' | 'casino' | 'contracts';

export const APP_ICONS = {
  contracts: '<path fill-rule="evenodd" d="M11 2h2v3.100A7 7 0 0 1 18.900 11H22v2h-3.100A7 7 0 0 1 13 18.900V22h-2v-3.100A7 7 0 0 1 5.100 13H2v-2h3.100A7 7 0 0 1 11 5.100zm1 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10m0 3.300a1.700 1.700 0 1 1 0 3.400 1.700 1.700 0 0 1 0-3.400"/>',
  biz: '<path d="M4 9.5 5.5 4h13L20 9.5a2.6 2.6 0 0 1-4 2.200 2.600 2.600 0 0 1-4 0 2.600 2.600 0 0 1-4 0A2.600 2.600 0 0 1 4 9.500M5 13.300a4 4 0 0 0 1.500.300V20h4.500v-4.500h2V20H17.500v-6.400a4 4 0 0 0 1.500-.300V21.500H5z"/>',
  market: '<path d="M3.500 18.500 9 12l3.500 3.500 6-7.500V11h2V4.500H14v2h3.200l-4.800 6L9 9l-7 8.200z"/><path d="M3 20h18v1.500H3z"/>',
  casino: '<path fill-rule="evenodd" d="M6.500 3h11A3.500 3.500 0 0 1 21 6.500v11a3.500 3.500 0 0 1-3.500 3.500h-11A3.500 3.500 0 0 1 3 17.500v-11A3.500 3.500 0 0 1 6.500 3M8 6.300a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400m8 0a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400m-4 4a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400m-4 4a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400m8 0a1.700 1.700 0 1 0 0 3.400 1.700 1.700 0 0 0 0-3.400"/>',
};
export const APP_TINTS: Record<string, string> = { biz: '#c9971c', market: '#2a6fdb', casino: '#b8233f', contracts: '#2b2b33' };

export const APP_CSS = `
#sw-phone .lede { display: flex; gap: 10px; margin: 0 0 14px; }
#sw-phone .lede div { flex: 1; padding: 11px 12px; border-radius: 16px; background: #fff; box-shadow: 0 1px 6px rgba(90,30,50,.08); font: 600 13px/1.2 'Barlow', sans-serif; color: #7a5f67; }
#sw-phone .lede b { display: block; margin-top: 3px; font: 800 20px/1 'Barlow Condensed', sans-serif; color: #2a1c22; font-variant-numeric: tabular-nums; }
#sw-phone .chip { display: flex; gap: 12px; align-items: center; padding: 13px 15px 0; }
#sw-phone .chip i { flex: none; display: grid; place-items: center; width: 42px; height: 42px; border-radius: 13px; background: #f3dfd3; }
#sw-phone .chip i svg { width: 24px; height: 24px; fill: #7a4d5a; }
#sw-phone .chip.own i { background: #ffe9b0; }
#sw-phone .chip.own i svg { fill: #8a5a00; }
#sw-phone .chip div { flex: 1; font: 800 17px/1.15 'Barlow', sans-serif; }
#sw-phone .chip small { display: block; margin-top: 2px; font: 600 13px/1.2 'Barlow', sans-serif; color: #9a7f86; }
#sw-phone .chip span { font: 800 18px/1 'Barlow Condensed', sans-serif; color: #17774a; white-space: nowrap; font-variant-numeric: tabular-nums; }
#sw-phone .short .chip span { color: #b0455a; }
#sw-phone .bar { height: 6px; margin: 10px 15px 0; border-radius: 3px; background: #f3dfd3; overflow: hidden; }
#sw-phone .bar i { display: block; height: 100%; background: #e0a41c; border-radius: 3px; }
#sw-phone .ups { margin: 4px 0 14px; }
#sw-phone .up { display: flex; align-items: center; gap: 10px; padding: 11px 0; border-top: 1px solid #f0ddd1; }
#sw-phone .up div { flex: 1; font: 700 15px/1.25 'Barlow', sans-serif; color: #2a1c22; }
#sw-phone .up small { display: block; font: 500 13px/1.3 'Barlow', sans-serif; color: #8a6f77; }
#sw-phone .up .big { width: auto; margin: 0; padding: 9px 12px; font-size: 14px; border-radius: 11px; white-space: nowrap; }
#sw-phone .perk { margin: 0 0 14px; padding: 12px 14px; border-radius: 16px; background: #fff4d6; color: #6a4a00; font: 600 14px/1.4 'Barlow', sans-serif; }
#sw-phone .perk b { display: block; font-weight: 800; color: #4a3300; }
#sw-phone .tick { margin: 0 0 12px; padding: 10px 13px; border-radius: 14px; background: #13233f; color: #dfe9ff; font: 600 13px/1.4 'Barlow', sans-serif; }
#sw-phone .tick div { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#sw-phone .tick .u { color: #7ee2a8; } #sw-phone .tick .d { color: #ff8f9f; }
#sw-phone .stk { all: unset; box-sizing: border-box; cursor: pointer; display: grid; grid-template-columns: 1fr 74px 64px; align-items: center; gap: 8px; width: 100%; padding: 10px 4px; border-top: 1px solid #f0ddd1; }
#sw-phone .stk:hover { background: rgba(255,255,255,.55); }
#sw-phone .stk b { display: block; font: 800 16px/1 'Barlow Condensed', sans-serif; letter-spacing: .02em; }
#sw-phone .stk small { display: block; margin-top: 3px; font: 500 12px/1.2 'Barlow', sans-serif; color: #8a6f77; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#sw-phone .stk svg { width: 74px; height: 26px; }
#sw-phone .stk em { font: 800 15px/1.1 'Barlow Condensed', sans-serif; font-style: normal; text-align: right; font-variant-numeric: tabular-nums; }
#sw-phone .stk em i { display: block; font-style: normal; font-size: 13px; }
#sw-phone .g { color: #17774a; } #sw-phone .r { color: #c23a55; }
#sw-phone .chart { display: block; width: 100%; height: 130px; margin: 4px 0 10px; }
#sw-phone .price { font: 800 40px/1 'Barlow Condensed', sans-serif; font-variant-numeric: tabular-nums; }
#sw-phone .grid3 { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 6px 0; }
#sw-phone .grid3 .big, #sw-phone .grid2 .big { margin: 0; padding: 11px 4px; font-size: 14px; border-radius: 12px; }
#sw-phone .grid2 { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin: 6px 0; }
#sw-phone .chips { display: flex; gap: 6px; margin: 0 0 12px; }
#sw-phone .chips button { all: unset; cursor: pointer; flex: 1; padding: 9px 0; border-radius: 999px; text-align: center; background: #fff; box-shadow: inset 0 0 0 2px #ead3c6; font: 800 14px/1 'Barlow Condensed', sans-serif; color: #5a2438; }
#sw-phone .chips button.on { background: #2a1c22; color: #ffd166; box-shadow: none; }
#sw-phone .felt { margin: 0 0 12px; padding: 14px 12px; border-radius: 20px; background: radial-gradient(120% 90% at 50% 0%, #1f7a4f, #0f4d31); color: #eafff2; text-align: center; font: 600 14px/1.3 'Barlow', sans-serif; min-height: 168px; box-sizing: border-box; }
#sw-phone .felt h4 { margin: 2px 0 6px; font: 700 12px/1 'Barlow', sans-serif; letter-spacing: .08em; text-transform: uppercase; opacity: .75; }
#sw-phone .hand { display: flex; justify-content: center; gap: 5px; min-height: 58px; margin-bottom: 8px; }
#sw-phone .card2 { width: 40px; height: 56px; border-radius: 7px; background: #fff; color: #1d1d1f; display: grid; place-items: center; font: 800 18px/1 'Barlow', sans-serif; box-shadow: 0 2px 6px rgba(0,0,0,.3); animation: swDeal .25s ease-out; }
#sw-phone .card2.red { color: #c8213b; }
#sw-phone .card2.ten { font-size: 14px; letter-spacing: -.06em; }
#sw-phone .card2.back { background: repeating-linear-gradient(45deg, #b8233f 0 5px, #8f1a31 5px 10px); }
#sw-phone .say { margin-top: 4px; font: 800 17px/1.2 'Barlow', sans-serif; color: #ffd166; }
#sw-phone .ball { display: grid; place-items: center; width: 86px; height: 86px; margin: 8px auto 10px; border-radius: 50%; font: 800 38px/1 'Barlow Condensed', sans-serif; color: #fff; border: 5px solid #e9c46a; animation: swSpin .7s cubic-bezier(.2,.7,.3,1); }
#sw-phone .reels { display: flex; justify-content: center; gap: 6px; margin: 10px 0 12px; }
#sw-phone .reels div { width: 82px; height: 74px; border-radius: 12px; background: #fff; color: #2a1c22; display: grid; place-items: center; font: 800 21px/1 'Barlow Condensed', sans-serif; box-shadow: inset 0 -8px 12px rgba(0,0,0,.12); animation: swSpin .6s cubic-bezier(.2,.7,.3,1) both; }
#sw-phone .reels div:nth-child(2) { animation-duration: .8s; } #sw-phone .reels div:nth-child(3) { animation-duration: 1s; }
#sw-phone .pays { font: 500 12px/1.5 'Barlow', sans-serif; color: #8a6f77; }
@keyframes swDeal { from { transform: translateY(-14px) scale(.9); opacity: 0; } }
@keyframes swSpin { 0% { transform: rotate(-540deg) scale(.6); opacity: .3; } }
`;

// ------------------------------------------------------------------- the casino's games
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
type Card = { r: number; s: number };
const val = (h: Card[]) => {
  let t = 0, aces = 0;
  for (const c of h) {
    t += c.r === 0 ? 11 : Math.min(10, c.r + 1);
    if (c.r === 0) aces++;
  }
  while (t > 21 && aces--) t -= 10;
  return t;
};
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
/** the slot reels: name, weight, three in a row pays */
const SYMS: [string, number, number][] = [['7', 1, 60], ['BAR', 2, 25], ['Pelican', 3, 15], ['Palm', 4, 10], ['Shell', 5, 6], ['Lime', 6, 4]];
const SPOTS: [string, string, number][] = [
  ['red', 'Red', 2], ['black', 'Black', 2], ['odd', 'Odd', 2], ['even', 'Even', 2], ['low', '1 to 18', 2], ['high', '19 to 36', 2],
  ['d1', '1st 12', 3], ['d2', '2nd 12', 3], ['d3', '3rd 12', 3], ['zero', 'Zero', 36],
];
const wins = (spot: string, n: number) =>
  spot === 'zero' ? n === 0 : n === 0 ? false : spot === 'red' ? REDS.has(n) : spot === 'black' ? !REDS.has(n) : spot === 'odd' ? n % 2 === 1 : spot === 'even' ? n % 2 === 0 : spot === 'low' ? n <= 18 : spot === 'high' ? n >= 19 : spot === 'd1' ? n <= 12 : spot === 'd2' ? n > 12 && n <= 24 : n > 24;

export interface Ctx {
  spend(n: number): boolean;
  tell(s: string, secs?: number): void;
  go(p: string, a?: string): void;
  close(): void;
}

export class Apps {
  // the casino
  game: 'bj' | 'roulette' | 'slots' = 'bj';
  /** sat at a table in a casino: that game only, the room's limit, the room's name */
  lock: { max: number; label: string } | null = null;
  chip = 1000;
  private deck: Card[] = [];
  private you: Card[] = [];
  private dealer: Card[] = [];
  private bet = 0;
  private bjState: 'bet' | 'play' | 'done' = 'bet';
  private bjSay = '';
  private spin: { n: number; spot: string; won: number } | null = null;
  private reels: string[] | null = null;
  private slotSay = '';
  private spinKey = 0;
  /** goes up whenever something new should animate in (the phone redraws for the clock, too) */
  get animKey() {
    return this.spinKey;
  }

  constructor(private g: Game, private c: Ctx) {}

  /** the casino's bets may not be more than you have */
  private get stake() {
    return this.chip;
  }

  // ------------------------------------------------------------------- the buttons
  act(what: string, id: string): boolean {
    const g = this.g, w = g.wallet, f = g.fronts, mk = g.market;
    switch (what) {
      case 'front':
      case 'stock':
        this.c.go(what, id);
        return true;
      case 'buy-front': {
        const s = f.spec(id);
        if (f.owns(id) || !this.c.spend(s.price)) return true;
        f.buy(id);
        g.extras.waypoint = { ...f.place(id).door };
        g.hud.banner('SOLD', `${s.name} is yours`, '#ffc94d', 4);
        this.c.tell('It’s yours. Take the till at the door whenever you’re passing. The way there is on your radar.', 6);
        return false;
      }
      case 'up': {
        const [fid, u] = id.split(':') as [string, UpId];
        if (!f.owns(fid) || f.has(fid, u) || !this.c.spend(upPrice(f.spec(fid), u))) return true;
        f.upgrade(fid, u);
        this.c.tell(u === 'manager' ? 'Hired. The till comes to you now, every minute.' : u === 'security' ? 'Two big lads on the door. Nobody leans on it now.' : 'Done. It makes more from now on.');
        return false;
      }
      case 'way-front':
        g.extras.waypoint = { ...f.place(id).door };
        this.c.tell('On your radar.');
        return false;
      case 'sell-front': {
        const n = f.sell(id);
        if (n) g.pay(n);
        this.c.tell(`Sold, till and all, for ${cash(n)}.`);
        this.c.go('biz');
        return true;
      }
      case 'trade': {
        // id: "BUY:CFED:100" / "SELL:CFED:all"
        const [side, sid, amt] = id.split(':');
        const p = mk.price(sid), have = w.shares[sid] ?? { n: 0, cost: 0 };
        if (side === 'BUY') {
          const each = p * 1.005, n = amt === 'max' ? Math.floor(g.money / each) : +amt;
          if (n <= 0) return this.c.tell('Not enough for one share.'), false;
          const cost = Math.ceil(n * each);
          if (!this.c.spend(cost)) return true;
          w.shares[sid] = { n: have.n + n, cost: have.cost + cost };
          w.save();
          this.c.tell(`Bought ${n.toLocaleString()} ${sid} at ${cash2(each)}.`);
        } else {
          const n = amt === 'all' ? have.n : Math.min(have.n, +amt);
          if (n <= 0) return false;
          const get = Math.floor(n * p * 0.995), costPart = have.cost * (n / have.n);
          if (have.n - n > 0) w.shares[sid] = { n: have.n - n, cost: have.cost - costPart };
          else delete w.shares[sid];
          w.save();
          g.pay(get);
          const gain = get - costPart;
          this.c.tell(`Sold ${n.toLocaleString()} ${sid} for ${cash(get)}: ${gain >= 0 ? 'up' : 'down'} ${cash(Math.abs(gain))}.`);
        }
        return false;
      }
      case 'take-hit': {
        const c = g.gangs.contracts.find((q) => q.id === id);
        if (!c) return false;
        if (g.missions.active) return this.c.tell('Not in the middle of a job.'), false;
        if (g.gangs.job) return this.c.tell('One at a time. Finish the one you’ve got.'), false;
        g.gangs.take(c);
        this.c.close();
        return true;
      }
      case 'drop-hit':
        g.gangs.job = null;
        g.extras.waypoint = null;
        this.c.tell('Called off. Somebody else will get it.');
        return false;
      case 'way-turf': {
        const t = TURFS.find((q) => q.id === id);
        if (t) g.extras.waypoint = { ...t.at };
        this.c.tell('On your radar.');
        return false;
      }
      case 'new-hits':
        g.gangs.deal();
        return false;
      case 'leave-table':
        g.casinos.stopPlaying();
        return true;
      case 'game':
        this.game = id as typeof this.game;
        return false;
      case 'chip':
        this.chip = +id;
        return false;
      case 'deal': {
        if (this.bjState === 'play') return false;
        if (!this.c.spend(this.stake)) return true;
        this.bet = this.stake;
        w.stats.casino -= this.bet;
        if (this.deck.length < 15) this.shuffle();
        this.you = [this.draw(), this.draw()];
        this.dealer = [this.draw(), this.draw()];
        this.bjState = 'play';
        this.bjSay = '';
        this.spinKey++;
        if (val(this.you) === 21) this.settle(val(this.dealer) === 21 ? 'push' : 'bj');
        return false;
      }
      case 'hit':
        if (this.bjState !== 'play') return false;
        this.you.push(this.draw());
        this.spinKey++;
        if (val(this.you) > 21) this.settle('bust');
        else if (val(this.you) === 21) this.stand();
        return false;
      case 'stand':
        if (this.bjState === 'play') this.stand();
        return false;
      case 'double':
        if (this.bjState !== 'play' || this.you.length !== 2 || !this.c.spend(this.bet)) return true;
        w.stats.casino -= this.bet;
        this.bet *= 2;
        this.you.push(this.draw());
        if (val(this.you) > 21) this.settle('bust');
        else this.stand();
        return false;
      case 'spin': {
        if (!this.c.spend(this.stake)) return true;
        w.stats.casino -= this.stake;
        const n = Math.floor(Math.random() * 37), won = wins(id, n) ? this.stake * SPOTS.find((q) => q[0] === id)![2] : 0;
        if (won) this.payOut(won);
        this.spin = { n, spot: id, won };
        this.spinKey++;
        return false;
      }
      case 'pull': {
        if (!this.c.spend(this.stake)) return true;
        w.stats.casino -= this.stake;
        const tot = SYMS.reduce((a, s) => a + s[1], 0);
        const one = () => {
          let r = Math.random() * tot;
          for (const s of SYMS) if ((r -= s[1]) < 0) return s[0];
          return 'Lime';
        };
        const r = [one(), one(), one()];
        this.reels = r;
        this.spinKey++;
        const k: Record<string, number> = {};
        for (const s of r) k[s] = (k[s] ?? 0) + 1;
        const three = Object.keys(k).find((s) => k[s] === 3), two = Object.keys(k).find((s) => k[s] === 2);
        const x = three ? SYMS.find((s) => s[0] === three)![2] : two === '7' ? 4 : two ? 1.3 : 0;
        const won = Math.floor(this.stake * x);
        if (won) this.payOut(won);
        this.slotSay = three ? `Three ${three}s! It pays ${cash(won)}` : two ? `A pair of ${two}s pays ${cash(won)}` : 'Nothing. Again?';
        return false;
      }
    }
    return false;
  }

  private payOut(n: number) {
    const g = this.g;
    g.wallet.stats.casino += n;
    g.wallet.save();
    g.pay(n);
  }
  private shuffle() {
    this.deck = [];
    for (let d = 0; d < 4; d++) for (let s = 0; s < 4; s++) for (let r = 0; r < 13; r++) this.deck.push({ r, s });
    for (let i = this.deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]];
    }
  }
  private draw(): Card {
    if (!this.deck.length) this.shuffle();
    return this.deck.pop()!;
  }
  private stand() {
    while (val(this.dealer) < 17) this.dealer.push(this.draw());
    const y = val(this.you), d = val(this.dealer);
    this.settle(d > 21 || y > d ? 'win' : y === d ? 'push' : 'lose');
  }
  private settle(how: 'bj' | 'win' | 'push' | 'lose' | 'bust') {
    this.bjState = 'done';
    const b = this.bet;
    if (how === 'bj') this.payOut(Math.floor(b * 2.5)), (this.bjSay = `Blackjack! ${cash(b * 1.5)}`);
    else if (how === 'win') this.payOut(b * 2), (this.bjSay = `You win ${cash(b)}`);
    else if (how === 'push') this.payOut(b), (this.bjSay = 'Push. Your bet back.');
    else this.bjSay = how === 'bust' ? `Bust. ${cash(b)} to the house.` : `Dealer has ${val(this.dealer)}. ${cash(b)} to the house.`;
    this.g.wallet.save();
  }

  // ------------------------------------------------------------------- the pages
  page(p: AppPage, arg: string, nav: (t: string) => string, short: (n: number) => string): string {
    const g = this.g, w = g.wallet, f = g.fronts, mk = g.market, m = g.money;
    if (p === 'biz') {
      const mine = FRONTS.filter((q) => f.owns(q.id)), rate = mine.reduce((a, q) => a + f.rate(q.id), 0);
      const list = [...FRONTS].sort((a, b) => +f.owns(b.id) - +f.owns(a.id) || a.price - b.price);
      return nav('Business') + `<div class="body">${mine.length ? `<div class="lede"><div>A minute<b>${cash(rate)}</b></div><div>In the tills<b>${cash(f.tills)}</b></div></div>` : '<p>Buy a place, upgrade it, take the till when you pass. Each one gives you something of its own as well.</p>'}${list.map((q) => {
        const own = f.owns(q.id), o = w.fronts[q.id];
        const fill = own ? Math.min(1, o.till / f.cap(q.id)) : 0;
        return `<button class="card${own ? '' : short(q.price)}" data-do="front" data-id="${q.id}"><div class="chip${own ? ' own' : ''}"><i><svg viewBox="0 0 24 24">${APP_ICONS.biz}</svg></i><div>${q.name}<small>${q.kind} · ${q.area}</small></div><span>${own ? `${cash(f.rate(q.id))}/min` : cash(q.price)}</span></div>${own ? `<div class="bar"><i style="width:${(fill * 100).toFixed(0)}%"></i></div><div class="s">${o.ups.includes('manager') ? 'The manager pays it in' : `${cash(o.till)} in the till${fill >= 1 ? ' · full' : ''}`}${f.hit?.id === q.id ? ' · <b style="color:#c23a55">being shaken down</b>' : ''}</div>` : `<div class="s">${q.blurb}</div>`}</button>`;
      }).join('')}</div>`;
    }
    if (p === 'front') {
      const q = f.spec(arg), own = f.owns(q.id), o = w.fronts[q.id];
      const ups = UPS.map((u) => {
        const has = own && o.ups.includes(u.id), pr = upPrice(q, u.id);
        return `<div class="up"><div>${u.name}<small>${u.s}</small></div><button class="big${has ? ' two' : ''}" data-do="up" data-id="${q.id}:${u.id}" ${!own || has || m < pr ? 'disabled' : ''}>${has ? 'Done' : cash(pr)}</button></div>`;
      }).join('');
      return nav('') + `<div class="body" style="padding-top:8px"><h3>${q.name}</h3><p>${q.blurb}</p><div class="perk"><b>What it gets you</b>${q.perk}</div><div class="row">Where<b>${q.area}</b></div><div class="row">Makes<b>${cash(f.rate(q.id, o))} a minute${q.id === 'club' ? ' · double at night' : ''}</b></div>${own ? `<div class="row">In the till<b>${cash(o.till)} of ${cash(f.cap(q.id))}</b></div><div class="row">Made so far<b>${cash(o.made)}</b></div>` : `<div class="row">Pays for itself in<b>about ${Math.round(q.price / f.rate(q.id, o) / 60)} hours of play</b></div>`}<div class="ups">${ups}</div>${own ? `<div class="grid2"><button class="big" data-do="way-front" data-id="${q.id}">Show me the way</button><button class="big two" data-do="sell-front" data-id="${q.id}">Sell for ${cash(q.price * 0.6 + o.till)}</button></div>` : `<button class="big" data-do="buy-front" data-id="${q.id}" ${m < q.price ? 'disabled' : ''}>${m < q.price ? `${cash(q.price - m)} short` : `Buy it · ${cash(q.price)}`}</button><button class="big two" data-do="way-front" data-id="${q.id}">Go and look at it</button>`}</div>`;
    }
    if (p === 'contracts') {
      const gg = g.gangs, job = gg.job, mine = TURFS.filter((t) => gg.owns(t));
      const crewOf = (id: string) => CREWS.find((c) => c.id === id)!;
      const card = (c: (typeof gg.contracts)[number]) => {
        const t = TURFS.find((q) => q.id === c.turf)!, cr = crewOf(c.crew), on = job?.id === c.id;
        return `<div class="card"><div class="chip"><i style="background:${cr.css}33"><svg viewBox="0 0 24 24" style="fill:${cr.css}">${APP_ICONS.contracts}</svg></i><div>${c.who}<small>${cr.name} · ${t.name}</small></div><span>${cash(c.pay)}</span></div><div class="s">With ${c.guards} of his crew around him, armed.${on ? ' <b style="color:#c23a55">Yours now.</b>' : ''}</div><div class="duo">${on ? '<button class="big two" data-do="drop-hit">Call it off</button>' : `<button class="big" data-do="take-hit" data-id="${c.id}" ${job ? 'disabled' : ''}>Take the contract</button>`}</div></div>`;
      };
      const turf = TURFS.map((t) => {
        const own = gg.owns(t), cr = crewOf(t.crew);
        return `<div class="up"><div>${t.name}<small>${own ? 'Yours' : cr.name}${gg.war?.turf === t ? ' · war on' : ''}</small></div><button class="big two" data-do="way-turf" data-id="${t.id}">The way</button></div>`;
      }).join('');
      return nav('Contracts') + `<div class="body"><div class="lede"><div>Your turf<b>${mine.length} of ${TURFS.length}</b></div><div>It pays<b>${cash(gg.rate)}/min</b></div></div><p>Paid hits on the crews’ lieutenants. Or take a corner: clear it, then hold it while they come back for it.</p>${gg.contracts.map(card).join('')}<button class="big two" data-do="new-hits" ${job ? 'disabled' : ''}>Different names</button><h3 style="margin:18px 0 4px;font-size:20px">The turfs</h3><div class="ups">${turf}</div></div>`;
    }
    if (p === 'market') {
      const held = Object.entries(w.shares), value = held.reduce((a, [id, s]) => a + s.n * mk.price(id), 0), cost = held.reduce((a, [, s]) => a + s.cost, 0);
      const news = mk.news.slice(0, 3).map((n) => `<div class="${n.up ? 'u' : 'd'}">${n.up ? '▲' : '▼'} ${n.t}</div>`).join('') || '<div>Quiet on the exchange.</div>';
      return nav('Market') + `<div class="body">${held.length ? `<div class="lede"><div>Your shares<b>${cash(value)}</b></div><div>Up or down<b class="${value >= cost ? 'g' : 'r'}">${value >= cost ? '+' : '-'}${cash(Math.abs(value - cost))}</b></div></div>` : '<p>Prices move by themselves, and with what you do. Rob a bank and its stock falls; the guards’ goes up.</p>'}<div class="tick">${news}</div>${STOCKS.map((s) => {
        const ch = mk.change(s.id), own = w.shares[s.id];
        return `<button class="stk" data-do="stock" data-id="${s.id}"><div><b>${s.id}${own ? ' <span class="tag">' + own.n.toLocaleString() + '</span>' : ''}</b><small>${s.name}</small></div>${spark(mk.q[s.id].h, ch >= 0)}<em class="${ch >= 0 ? 'g' : 'r'}">${cash2(mk.price(s.id))}<i>${ch >= 0 ? '+' : ''}${(ch * 100).toFixed(1)}%</i></em></button>`;
      }).join('')}</div>`;
    }
    if (p === 'stock') {
      const s = STOCKS.find((q) => q.id === arg)!, q = mk.q[s.id], ch = mk.change(s.id), own = w.shares[s.id], p0 = q.p;
      const val0 = own ? own.n * p0 : 0, gain = own ? val0 - own.cost : 0;
      const canBuy = (n: number) => m >= Math.ceil(n * p0 * 1.005);
      return nav(s.id) + `<div class="body" style="padding-top:6px"><h3>${s.name}</h3><p style="margin:0 0 4px">${s.what}. ${s.moves}</p><div class="price">${cash2(p0)} <span class="${ch >= 0 ? 'g' : 'r'}" style="font-size:20px">${ch >= 0 ? '+' : ''}${(ch * 100).toFixed(1)}%</span></div>${chart(q.h, ch >= 0)}${own ? `<div class="row">You own<b>${own.n.toLocaleString()} shares</b></div><div class="row">Worth<b>${cash(val0)}</b></div><div class="row">Up or down<b class="${gain >= 0 ? 'g' : 'r'}">${gain >= 0 ? '+' : '-'}${cash(Math.abs(gain))}</b></div>` : '<div class="row">You own<b>None yet</b></div>'}<div class="grid3">${[10, 100, 1000].map((n) => `<button class="big" data-do="trade" data-id="BUY:${s.id}:${n}" ${canBuy(n) ? '' : 'disabled'}>Buy ${n.toLocaleString()}</button>`).join('')}</div><button class="big" data-do="trade" data-id="BUY:${s.id}:max" ${canBuy(1) ? '' : 'disabled'}>Buy with everything · ${Math.floor(m / (p0 * 1.005)).toLocaleString()}</button>${own ? `<div class="grid3">${[10, 100].map((n) => `<button class="big two" data-do="trade" data-id="SELL:${s.id}:${n}" ${own.n >= n ? '' : 'disabled'}>Sell ${n}</button>`).join('')}<button class="big two" data-do="trade" data-id="SELL:${s.id}:all">Sell all</button></div>` : ''}<p style="margin-top:10px;font-size:13px">Bought a little above the price, sold a little below: the broker’s half a percent.</p></div>`;
    }
    // the casino
    const tabs = this.lock ? '' : `<div class="tabs">${(['bj', 'roulette', 'slots'] as const).map((k) => `<button class="${this.game === k ? 'on' : ''}" data-do="game" data-id="${k}">${k === 'bj' ? 'Blackjack' : k === 'roulette' ? 'Roulette' : 'Slots'}</button>`).join('')}</div>`;
    const playing = this.game === 'bj' && this.bjState === 'play';
    const stakes = this.lock ? [100, 1000, 10000, 50000, 250000].filter((n) => n <= this.lock!.max) : [100, 1000, 10000, 50000];
    if (!stakes.includes(this.chip)) this.chip = stakes[Math.min(1, stakes.length - 1)];
    const chips = `<div class="chips">${stakes.map((n) => `<button class="${this.chip === n ? 'on' : ''}" data-do="chip" data-id="${n}" ${playing ? 'disabled' : ''}>${n >= 1000 ? `$${n / 1000}k` : `$${n}`}</button>`).join('')}</div>`;
    let table = '';
    if (this.game === 'bj') {
      const hide = this.bjState === 'play';
      const show = (h: Card[], hideSecond = false) => h.map((c, i) => (hideSecond && i === 1 ? '<div class="card2 back"></div>' : `<div class="card2${c.s === 1 || c.s === 2 ? ' red' : ''}${c.r === 9 ? ' ten' : ''}">${RANKS[c.r]}${SUITS[c.s]}</div>`)).join('');
      table = `<div class="felt"><h4>Dealer${this.dealer.length && !hide ? ` · ${val(this.dealer)}` : ''}</h4><div class="hand">${show(this.dealer, hide)}</div><h4>You${this.you.length ? ` · ${val(this.you)}` : ''}${this.bet && this.bjState !== 'bet' ? ` · bet ${cash(this.bet)}` : ''}</h4><div class="hand">${show(this.you)}</div><div class="say">${this.bjSay || (this.bjState === 'bet' ? 'Dealer stands on 17. Blackjack pays 3 to 2.' : '')}</div></div>`;
      table += playing
        ? `<div class="grid3"><button class="big" data-do="hit">Hit</button><button class="big" data-do="stand">Stand</button><button class="big two" data-do="double" ${this.you.length !== 2 || m < this.bet ? 'disabled' : ''}>Double</button></div>`
        : `<button class="big" data-do="deal" ${m < this.stake ? 'disabled' : ''}>${m < this.stake ? 'Not enough for that chip' : `Deal · ${cash(this.stake)}`}</button>`;
    } else if (this.game === 'roulette') {
      const s = this.spin, col = s ? (s.n === 0 ? '#1f8a54' : REDS.has(s.n) ? '#c8213b' : '#1d1d1f') : '#3a2b31';
      table = `<div class="felt"><h4>Single zero</h4><div class="ball" style="background:${col}" data-k="${this.spinKey}">${s ? s.n : '?'}</div><div class="say">${s ? (s.won ? `${SPOTS.find((q) => q[0] === s.spot)![1]}: you win ${cash(s.won - s.won / SPOTS.find((q) => q[0] === s.spot)![2])}` : `${SPOTS.find((q) => q[0] === s.spot)![1]} loses.`) : 'Pick where your chip goes and it spins.'}</div></div><div class="grid3">${SPOTS.map(([k, t, x]) => `<button class="big${k === 'zero' ? '' : ' two'}" data-do="spin" data-id="${k}" ${m < this.stake ? 'disabled' : ''}>${t}<br><small style="font-weight:600;opacity:.7">pays ${x - 1} to 1</small></button>`).join('')}</div>`;
    } else {
      const r = this.reels ?? ['7', '7', '7'];
      table = `<div class="felt"><h4>Pelican Gold</h4><div class="reels" data-k="${this.spinKey}">${r.map((x) => `<div style="color:${x === '7' ? '#c8213b' : x === 'BAR' ? '#1d1d1f' : '#1f6e8a'}">${x}</div>`).join('')}</div><div class="say">${this.reels ? this.slotSay : 'Three in a row pays big.'}</div></div><button class="big" data-do="pull" ${m < this.stake ? 'disabled' : ''}>Pull · ${cash(this.stake)}</button><p class="pays" style="margin-top:10px">Three 7s pay 60×, BAR 25×, Pelican 15×, Palm 10×, Shell 6×, Lime 4×. A pair of 7s 4×, any other pair 1.3×.</p>`;
    }
    const net = w.stats.casino;
    return nav(this.lock ? this.lock.label : 'Lucky Pelican') + `<div class="body">${tabs}${chips}${table}${this.lock ? '<button class="big two" style="margin-top:10px" data-do="leave-table">Leave the table</button>' : ''}<p class="pays" style="margin-top:12px">All told at the Lucky Pelican: <b class="${net >= 0 ? 'g' : 'r'}">${net >= 0 ? '+' : '-'}${cash(Math.abs(net))}</b></p></div>`;
  }

  /** for the wallet: what the shares are worth */
  get sharesWorth() {
    const w = this.g.wallet;
    return Object.entries(w.shares).reduce((a, [id, s]) => a + (this.g.market.q[id] ? s.n * this.g.market.price(id) : 0), 0);
  }
}

const cash2 = (n: number) => '$' + n.toFixed(2);
function path(h: number[], W: number, H: number, pad = 2) {
  const lo = Math.min(...h), hi = Math.max(...h), span = hi - lo || 1;
  return h.map((v, i) => `${i ? 'L' : 'M'}${((i / (h.length - 1)) * W).toFixed(1)},${(pad + (1 - (v - lo) / span) * (H - pad * 2)).toFixed(1)}`).join('');
}
function spark(h: number[], up: boolean) {
  return `<svg viewBox="0 0 74 26" preserveAspectRatio="none"><path d="${path(h, 74, 26)}" fill="none" stroke="${up ? '#17774a' : '#c23a55'}" stroke-width="1.8" stroke-linejoin="round"/></svg>`;
}
function chart(h: number[], up: boolean) {
  const d = path(h, 300, 130, 6), c = up ? '#17774a' : '#c23a55';
  return `<svg class="chart" viewBox="0 0 300 130" preserveAspectRatio="none"><path d="${d}L300,130L0,130Z" fill="${c}" opacity=".1"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.4" stroke-linejoin="round"/></svg>`;
}
