// Desktop-style menus: a menu bar with nested submenus, shortcuts and check marks.
// An item is { label, key, run, items (array or function returning one), checked, disabled }
// or 'sep', or { header: 'text' }.
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
export const keyLabel = (k) => (k ? (isMac ? k.replace(/Ctrl\+/g, '⌘').replace(/Shift\+/g, '⇧').replace(/Alt\+/g, '⌥').replace(/\+/g, '') : k) : '');
const ARROW = '<svg class="sub" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';

let openStack = [];
function closeFrom(level) {
  while (openStack.length > level) {
    const m = openStack.pop();
    m.el.remove();
    m.anchor?.classList.remove('open');
  }
}
export function closeMenus() { closeFrom(0); document.querySelectorAll('.m-top.open').forEach((t) => t.classList.remove('open')); barActive = false; }

function render(items, level, anchorRect, anchorEl, side = 'below') {
  closeFrom(level);
  let list = typeof items === 'function' ? items() : items;
  if (list && typeof list.then === 'function') {
    // Data still loading: show a placeholder, then fill the same menu in when it arrives.
    const promise = list;
    list = [{ header: 'Loading…' }];
    promise.then((real) => {
      const still = openStack[level];
      if (still && still.anchor === anchorEl) render(() => real, level, anchorRect, anchorEl, side);
    }, () => {});
  }
  const el = document.createElement('div');
  el.className = 'menu-pop';
  el.setAttribute('role', 'menu');
  for (const it of list) {
    if (!it) continue;
    if (it === 'sep') { el.insertAdjacentHTML('beforeend', '<div class="sep"></div>'); continue; }
    if (it.header) { const h = document.createElement('div'); h.className = 'hdr'; h.textContent = it.header; el.append(h); continue; }
    const b = document.createElement('button');
    b.className = `mi${it.checked ? ' checked' : ''}`;
    b.disabled = !!it.disabled;
    b.setAttribute('role', 'menuitem');
    const lbl = document.createElement('span'); lbl.className = 'lbl'; lbl.textContent = it.label;
    b.append(lbl);
    if (it.items) b.insertAdjacentHTML('beforeend', ARROW);
    else if (it.key) { const k = document.createElement('span'); k.className = 'key'; k.textContent = keyLabel(it.key); b.append(k); }
    if (it.items) {
      let t;
      const openSub = () => { clearTimeout(t); const r = b.getBoundingClientRect(); render(it.items, level + 1, r, b, 'right'); b.classList.add('open'); };
      b.addEventListener('mouseenter', () => { t = setTimeout(openSub, 120); });
      b.addEventListener('mouseleave', () => clearTimeout(t));
      b.addEventListener('click', (e) => { e.stopPropagation(); openSub(); });
    } else {
      b.addEventListener('mouseenter', () => closeFrom(level + 1));
      b.addEventListener('click', (e) => { e.stopPropagation(); closeMenus(); it.run?.(); });
    }
    el.append(b);
  }
  if (!el.children.length) el.insertAdjacentHTML('beforeend', '<div class="hdr">Nothing here yet</div>');
  document.body.append(el);
  const w = el.offsetWidth, h = el.offsetHeight;
  let x, y;
  if (side === 'right') { x = anchorRect.right - 2; y = anchorRect.top - 5; if (x + w > innerWidth) x = anchorRect.left - w + 2; }
  else { x = anchorRect.left; y = anchorRect.bottom + 2; }
  x = Math.max(4, Math.min(x, innerWidth - w - 4));
  y = Math.max(4, Math.min(y, innerHeight - h - 4));
  el.style.left = `${x}px`; el.style.top = `${y}px`;
  openStack.push({ el, anchor: anchorEl });
  return el;
}

let barActive = false;
export function buildMenuBar(container, menus) {
  container.innerHTML = '';
  for (const m of menus) {
    const t = document.createElement('button');
    t.className = 'm-top'; t.textContent = m.label;
    const open = () => {
      document.querySelectorAll('.m-top.open').forEach((x) => x.classList.remove('open'));
      t.classList.add('open'); barActive = true;
      render(m.items, 0, t.getBoundingClientRect(), null);
    };
    t.addEventListener('click', (e) => { e.stopPropagation(); if (t.classList.contains('open')) closeMenus(); else open(); });
    t.addEventListener('mouseenter', () => { if (barActive && !t.classList.contains('open')) open(); });
    container.append(t);
  }
}

// A one-off menu (right-click, "…" buttons).
export function popupMenu(x, y, items) {
  closeMenus();
  render(items, 0, { left: x, right: x, top: y, bottom: y }, null);
  barActive = false;
}

addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu-pop') && !e.target.closest('.m-top')) closeMenus(); }, true);
addEventListener('keydown', (e) => { if (e.key === 'Escape' && openStack.length) { closeMenus(); e.stopPropagation(); } }, true);
addEventListener('blur', closeMenus);
