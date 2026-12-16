import { account, signIn, signOut, saveToCloud } from '../account';

/**
 * The account strip on the title and pause screens: "Sign in to save your progress" or "Signed in as X · saved",
 * and the little sign-in / new-account card it opens.
 */

const CSS = `
.sw-acct { margin: 26px auto 0; display: flex; gap: 10px; align-items: center; justify-content: center; flex-wrap: wrap; font: 600 14px/1.4 Barlow, sans-serif; color: #fff; }
.sw-acct .who { padding: 8px 14px; border-radius: 999px; background: rgba(255,255,255,.1); }
.sw-acct .who b { color: #ffd166; }
.sw-acct .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; margin-right: 7px; background: #7ee08a; vertical-align: 1px; }
.sw-acct .dot.off { background: #ff8f6b; }
.sw-acct button { margin: 0 !important; padding: 9px 18px !important; font: 800 13px/1 Barlow, sans-serif !important; letter-spacing: .08em; border-radius: 999px; border: 0; cursor: pointer; box-shadow: none !important; }
.sw-acct .main { background: #ffd166 !important; color: #2b1036 !important; }
.sw-acct .ghost { background: rgba(255,255,255,.14) !important; color: #fff !important; }
.sw-acard { position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; background: rgba(8,6,16,.62); font-family: Barlow, sans-serif; color: #fff; }
.sw-acard form { width: min(360px, 86vw); padding: 26px 26px 22px; border-radius: 22px; background: linear-gradient(180deg, #2a1838, #170f22); box-shadow: 0 24px 80px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.08); }
.sw-acard h2 { margin: 0 0 4px; font: 400 26px/1.1 Bungee, Barlow, sans-serif; color: #ffd166; }
.sw-acard p { margin: 0 0 18px; font: 500 14px/1.45 Barlow, sans-serif; opacity: .8; }
.sw-acard label { display: block; margin: 12px 0 6px; font: 700 12px/1 Barlow, sans-serif; letter-spacing: .16em; text-transform: uppercase; opacity: .75; }
.sw-acard input { box-sizing: border-box; width: 100%; padding: 12px 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.07); color: #fff; font: 600 17px/1.2 Barlow, sans-serif; outline: none; }
.sw-acard input:focus { border-color: #ffd166; background: rgba(255,255,255,.1); }
.sw-acard .err { min-height: 20px; margin-top: 12px; font: 600 14px/1.4 Barlow, sans-serif; color: #ff9b85; }
.sw-acard .go { width: 100%; margin-top: 8px; padding: 14px; border: 0; border-radius: 999px; background: #ffd166; color: #2b1036; font: 800 16px/1 Barlow, sans-serif; letter-spacing: .1em; cursor: pointer; }
.sw-acard .go:disabled { opacity: .6; cursor: wait; }
.sw-acard .swap { display: block; margin: 14px auto 0; border: 0; background: none; color: #fff; opacity: .75; font: 600 14px Barlow, sans-serif; cursor: pointer; text-decoration: underline; }
.sw-acard .x { float: right; margin: -10px -8px 0 0; border: 0; background: none; color: #fff; opacity: .6; font: 400 26px/1 Barlow; cursor: pointer; }
`;
let styled = false;
function style() {
  if (styled) return;
  styled = true;
  const s = document.createElement('style');
  s.textContent = CSS;
  document.head.appendChild(s);
}

/** the strip; `onChange` runs after signing in or out without a reload */
export function accountStrip(onChange: () => void): HTMLElement {
  style();
  const el = document.createElement('div');
  el.className = 'sw-acct';
  // (a click here must not reach the pause screen's "click anywhere to resume")
  el.addEventListener('click', (e) => e.stopPropagation());
  const draw = () => {
    if (!el.isConnected && el.childElementCount) {
      account.onStatus = null;
      return;
    }
    const n = account.name;
    if (n) {
      const off = account.status === 'offline';
      const st = account.status === 'saving' ? 'saving…' : off ? 'offline: saved here, sent when back online' : 'progress saved to your account';
      el.innerHTML = `<span class="who"><span class="dot${off ? ' off' : ''}"></span>Signed in as <b></b> · ${st}</span><button class="ghost" data-k="out">SIGN OUT</button>`;
      el.querySelector('b')!.textContent = n;
    } else {
      el.innerHTML = `<span class="who" style="background:none">Sign in to keep your progress on any computer</span><button class="main" data-k="in">SIGN IN</button><button class="ghost" data-k="new">CREATE ACCOUNT</button>`;
    }
  };
  account.onStatus = draw;
  el.addEventListener('click', async (e) => {
    const k = (e.target as HTMLElement).closest('button')?.dataset.k;
    if (k === 'in' || k === 'new') openCard(k === 'new', () => {
      draw();
      onChange();
    });
    if (k === 'out') {
      el.innerHTML = '<span class="who">Saving and signing out…</span>';
      await signOut();
      location.reload();
    }
  });
  draw();
  if (account.name) void saveToCloud();
  return el;
}

/** the card: sign in, or make an account */
export function openCard(create: boolean, done: () => void) {
  style();
  document.exitPointerLock?.();
  const el = document.createElement('div');
  el.className = 'sw-acard';
  const draw = () => {
    el.innerHTML = `<form autocomplete="on"><button type="button" class="x" aria-label="Close">×</button>
      <h2>${create ? 'New account' : 'Sign in'}</h2>
      <p>${create ? 'Your progress so far goes with it: money, homes, cars, missions. Play on any computer and pick up where you left off.' : 'Your progress comes back: money, homes, cars, missions.'}</p>
      <label for="sw-an">Name</label><input id="sw-an" name="username" autocomplete="username" maxlength="16" spellcheck="false" autocapitalize="off" placeholder="3–16 letters or numbers">
      <label for="sw-ap">Password</label><input id="sw-ap" name="password" type="password" autocomplete="${create ? 'new-password' : 'current-password'}" placeholder="${create ? 'at least 6 characters' : ''}">
      <div class="err" role="alert"></div>
      <button class="go" type="submit">${create ? 'CREATE ACCOUNT' : 'SIGN IN'}</button>
      <button class="swap" type="button">${create ? 'I already have an account' : 'New here? Create an account'}</button></form>`;
    const f = el.querySelector('form')!, err = el.querySelector('.err')!, go = el.querySelector('.go') as HTMLButtonElement;
    (el.querySelector('#sw-an') as HTMLInputElement).focus();
    el.querySelector('.x')!.addEventListener('click', () => el.remove());
    el.querySelector('.swap')!.addEventListener('click', () => {
      create = !create;
      draw();
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = (el.querySelector('#sw-an') as HTMLInputElement).value.trim();
      const pw = (el.querySelector('#sw-ap') as HTMLInputElement).value;
      go.disabled = true;
      go.textContent = create ? 'CREATING…' : 'SIGNING IN…';
      err.textContent = '';
      try {
        const r = await signIn(name, pw, create);
        if (r === 'reload') {
          go.textContent = 'LOADING YOUR GAME…';
          location.reload();
          return;
        }
        el.remove();
        done();
      } catch (x) {
        err.textContent = (x as Error).message;
        go.disabled = false;
        go.textContent = create ? 'CREATE ACCOUNT' : 'SIGN IN';
      }
    });
  };
  // keys typed here are not the game's
  el.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') el.remove();
  });
  el.addEventListener('keyup', (e) => e.stopPropagation());
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === el) el.remove();
  });
  draw();
  document.body.appendChild(el);
}
