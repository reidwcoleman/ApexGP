import { cash } from '../game/wallet';
import { MATES } from '../game/crew';

/** The job laid out before you walk in: how you are going to do it, who is coming, and what it should pay. */

export type Way = 'loud' | 'drill' | 'quiet';
export const WAYS: Record<Way, { name: string; line: string; steps: string[]; alarm: string; heat: string }> = {
  loud: { name: 'Smash and grab', line: 'Blow the strongroom and fill the bags before they get here.', steps: ['Plant the charge', 'Grab the cash', 'Shoot your way out'], alarm: 'Rings at once', heat: 'Heavy' },
  drill: { name: 'The drill', line: 'Set the drill, hold the lobby while it goes through.', steps: ['Set the drill', 'Hold the lobby', 'Fill the bags'], alarm: 'After 40 seconds', heat: 'Medium' },
  quiet: { name: 'Nobody move', line: 'Somebody inside sits on the alarm. Crack the lock by hand and stroll out.', steps: ['Crack the lock', 'Fill the bags', 'Walk, do not run'], alarm: 'After 90 seconds', heat: 'None, if you are quick' },
};
export const CUT = 0.1;

const CSS = `
#sw-plan { position: fixed; inset: 0; z-index: 17; display: grid; place-items: center; background: rgba(9,12,18,.84); color: #f6efe2; font-family: 'Barlow', system-ui, sans-serif; }
#sw-plan .sheet { width: min(1040px, 94vw); max-height: 94vh; overflow: auto; scrollbar-width: none; }
#sw-plan header { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; margin-bottom: 18px; }
#sw-plan h1 { margin: 0; font: 400 clamp(28px, 4vw, 46px)/1 'Bungee', 'Barlow', sans-serif; }
#sw-plan header p { margin: 8px 0 0; font: 500 17px/1.4 'Barlow', sans-serif; color: #cfc6b6; }
#sw-plan .pot { text-align: right; font: 600 15px/1.2 'Barlow', sans-serif; color: #cfc6b6; }
#sw-plan .pot b { display: block; font: 800 48px/1 'Barlow Condensed', sans-serif; color: #8df0a6; font-variant-numeric: tabular-nums; }
#sw-plan .ways { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
#sw-plan button { font: inherit; color: inherit; text-align: left; cursor: pointer; }
#sw-plan .way { padding: 18px 18px 16px; border: 2px solid rgba(246,239,226,.16); border-radius: 14px; background: #171c25; transition: border-color .12s, background .12s; }
#sw-plan .way:hover { border-color: rgba(246,239,226,.45); }
#sw-plan .way.on { border-color: #ffd166; background: #262318; }
#sw-plan .way h2 { margin: 0 0 6px; font: 800 23px/1.1 'Barlow', sans-serif; }
#sw-plan .way p { margin: 0 0 14px; min-height: 63px; font: 500 15px/1.4 'Barlow', sans-serif; color: #cfc6b6; }
#sw-plan .way ol { margin: 0 0 14px; padding: 0 0 0 20px; font: 600 15px/1.65 'Barlow', sans-serif; }
#sw-plan .way dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font: 500 14px/1.3 'Barlow', sans-serif; color: #cfc6b6; }
#sw-plan .way dd { margin: 0; color: #f6efe2; font-weight: 700; }
#sw-plan .crew { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin: 12px 0 18px; }
#sw-plan .mate { display: flex; gap: 12px; align-items: center; padding: 12px 14px; border: 2px solid rgba(246,239,226,.16); border-radius: 14px; background: #171c25; }
#sw-plan .mate:hover { border-color: rgba(246,239,226,.45); }
#sw-plan .mate.on { border-color: #8df0a6; background: #16261d; }
#sw-plan .mate i { flex: none; width: 24px; height: 24px; border-radius: 7px; border: 2px solid rgba(246,239,226,.5); display: grid; place-items: center; font: 900 15px/1 'Barlow', sans-serif; color: transparent; }
#sw-plan .mate.on i { background: #8df0a6; border-color: #8df0a6; color: #10241a; }
#sw-plan .mate b { display: block; font: 800 17px/1.2 'Barlow', sans-serif; }
#sw-plan .mate span { font: 500 14px/1.3 'Barlow', sans-serif; color: #cfc6b6; }
#sw-plan footer { display: flex; gap: 12px; align-items: center; justify-content: space-between; }
#sw-plan footer p { margin: 0; font: 500 15px/1.4 'Barlow', sans-serif; color: #cfc6b6; }
#sw-plan .go { border: 0; border-radius: 12px; padding: 17px 40px; background: #ffd166; color: #2a1c08; font: 800 19px/1 'Barlow', sans-serif; text-align: center; }
#sw-plan .go:hover { background: #ffe19a; }
#sw-plan .no { border: 0; background: none; padding: 17px 18px; font: 700 16px/1 'Barlow', sans-serif; color: #cfc6b6; }
#sw-plan button:focus-visible { outline: 3px solid #7cc6ff; outline-offset: 2px; }
#sw-share { position: fixed; left: 50%; top: 50%; transform: translate(-50%, -50%); z-index: 13; width: min(430px, 90vw); padding: 24px 26px 20px; border-radius: 16px; background: rgba(15,19,26,.93); color: #f6efe2; font-family: 'Barlow', sans-serif; pointer-events: none; }
#sw-share h1 { margin: 0 0 14px; font: 400 30px/1 'Bungee', 'Barlow', sans-serif; color: #8df0a6; }
#sw-share div { display: flex; justify-content: space-between; padding: 7px 0; font: 600 17px/1.3 'Barlow', sans-serif; border-top: 1px solid rgba(246,239,226,.13); }
#sw-share div b { font: 800 19px/1.2 'Barlow Condensed', sans-serif; font-variant-numeric: tabular-nums; }
#sw-share div.sum { margin-top: 4px; font-size: 20px; }
#sw-share div.sum b { font-size: 34px; line-height: 1; color: #8df0a6; }
#sw-share div.miss { opacity: .45; }
@media (max-width: 760px) { #sw-plan .ways, #sw-plan .crew { grid-template-columns: 1fr; } #sw-plan .way p { min-height: 0; } }
`;
let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
}

export function planBoard(o: { name: string; worth: number; go(way: Way, crew: string[]): void; no(): void }): () => void {
  style();
  let way: Way = 'drill';
  const crew = new Set(['rosa', 'deke']);
  const el = document.createElement('div');
  el.id = 'sw-plan';
  const draw = () => {
    const share = Math.round(o.worth * (1 - CUT * crew.size));
    el.innerHTML = `<div class="sheet"><header><div><h1>${o.name}</h1><p>Pick how you do it and who comes along.</p></div><div class="pot"><b>${cash(share)}</b>your share of ${cash(o.worth)}</div></header>
      <div class="ways">${(Object.keys(WAYS) as Way[]).map((k) => { const w = WAYS[k]; return `<button class="way${k === way ? ' on' : ''}" data-way="${k}" aria-pressed="${k === way}"><h2>${w.name}</h2><p>${w.line}</p><ol>${w.steps.map((s) => `<li>${s}</li>`).join('')}</ol><dl><dt>Alarm</dt><dd>${w.alarm}</dd><dt>Police</dt><dd>${w.heat}</dd></dl></button>`; }).join('')}</div>
      <div class="crew">${MATES.map((m) => `<button class="mate${crew.has(m.id) ? ' on' : ''}" data-mate="${m.id}" aria-pressed="${crew.has(m.id)}"><i>&#10003;</i><div><b>${m.name}</b><span>${m.good}. Takes ${CUT * 100}%.</span></div></button>`).join('')}</div>
      <footer><p>The getaway car is waiting at the kerb. The money is yours once you lose the police.</p><div><button class="no" data-no>Not now</button><button class="go" data-go>Let's go</button></div></footer></div>`;
  };
  const close = () => {
    window.removeEventListener('keydown', key, true);
    el.remove();
  };
  const go = () => {
    close();
    o.go(way, [...crew]);
  };
  const key = (e: KeyboardEvent) => {
    if (e.code === 'Enter') go();
    else if (e.code === 'Escape') close(), o.no();
    else if (/^Digit[123]$/.test(e.code)) (way = (Object.keys(WAYS) as Way[])[+e.code.slice(5) - 1]), draw();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  window.addEventListener('keydown', key, true);
  el.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    if (b.dataset.way) way = b.dataset.way as Way;
    else if (b.dataset.mate) crew.has(b.dataset.mate) ? crew.delete(b.dataset.mate) : crew.add(b.dataset.mate);
    else if ('go' in b.dataset) return go();
    else return close(), o.no();
    draw();
  });
  draw();
  document.body.appendChild(el);
  return close;
}

/** how the money came out */
export function shareOut(title: string, rows: { t: string; v: string; miss?: boolean }[], total: number, secs = 9) {
  style();
  document.getElementById('sw-share')?.remove();
  const el = document.createElement('div');
  el.id = 'sw-share';
  el.innerHTML = `<h1>${title}</h1>${rows.map((r) => `<div class="${r.miss ? 'miss' : ''}">${r.t}<b>${r.v}</b></div>`).join('')}<div class="sum">Yours<b>${cash(total)}</b></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), secs * 1000);
}
