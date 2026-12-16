import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Game } from './game';
import { WEAPONS, type WeaponId } from './arsenal';
import { GUN_PARTS, PART_ORDER, canMod, optionsFor, type GunMods, type Option, type Part } from './gunmods';
import { inStory } from './mode';
import { cash } from './wallet';

/**
 * The gun shops: five of them, with GUNS in lights over the door. Inside is a bench with the gun on it, turning, and
 * what can be done to it down the side. In the story this is where every gun but the first comes from, and the parts,
 * and the ammunition. In Free Play everything is yours and nothing costs anything (and V, on foot, brings the bench to you).
 */
interface Shop {
  name: string;
  x: number;
  z: number;
  yaw: number;
}
const SHOPS: { name: string; near: [number, number] }[] = [
  { name: 'Tidewater Arms', near: [470, -60] },
  { name: 'Calle Gun & Pawn', near: [-184, 120] },
  { name: 'Northside Supply', near: [-60, -520] },
  { name: 'Grove Sporting Goods', near: [-180, 620] },
  { name: 'Last Chance Guns', near: [560, 620] },
];
/** what each costs, and the chapter it goes on the shelf */
const STOCK: Partial<Record<WeaponId, [number, number]>> = {
  bat: [60, 1], knife: [90, 1], katana: [1800, 2],
  pistol: [800, 1], revolver: [1400, 1], mpistol: [2400, 1], deagle: [3600, 2],
  micro: [1900, 1], smg: [2800, 1], pdw: [6400, 2], tommy: [5600, 2],
  sawnoff: [1100, 1], shotgun: [2400, 1], dbarrel: [3200, 2], autoshot: [11000, 3],
  ak: [5400, 1], rifle: [7200, 2], bullpup: [8600, 2], battle: [12500, 2], lmg: [24000, 3],
  sniper: [9500, 2], heavysniper: [32000, 3],
  grenade: [250, 2], molotov: [120, 1],
};
const ROUND: Record<number, number> = { 1: 1.5, 2: 1.2, 3: 5, 4: 2.6, 5: 16 };
const SHELVES: { name: string; slot: number }[] = [
  { name: 'Pistols', slot: 1 }, { name: 'SMGs', slot: 2 }, { name: 'Shotguns', slot: 3 }, { name: 'Rifles', slot: 4 }, { name: 'Long', slot: 5 }, { name: 'Melee', slot: 0 }, { name: 'Thrown', slot: 8 },
];
const ABOUT: Partial<Record<WeaponId, string>> = {
  bat: 'Ash. One owner.', knife: 'Quiet, if you can get that close.', katana: 'Sold as a wall ornament.',
  pistol: 'Fifteen rounds and no bad habits.', revolver: 'Six loud arguments.', mpistol: 'A pistol in a hurry.', deagle: 'Goes through one and into the next.',
  micro: 'Fits under a jacket.', smg: 'The one everybody asks for.', pdw: 'Forty rounds, hardly kicks.', tommy: 'Fifty in the drum. Older than the building.',
  sawnoff: 'Two barrels, no patience.', shotgun: 'Seven shells. Clears a room.', dbarrel: 'Twice, then think of something else.', autoshot: 'A shotgun that does not stop to pump.',
  ak: 'Works wet, works sandy, works.', rifle: 'What the police carry.', bullpup: 'A rifle, shorter.', battle: 'Slow, heavy, through car doors.', lmg: 'A hundred rounds. You will not be running.',
  sniper: 'From a rooftop, with time.', heavysniper: 'It stops cars.', grenade: 'Three seconds.', molotov: 'A bottle and a rag.',
};
/** the bench hangs in the sky, out of everybody's way */
const AT = new THREE.Vector3(200, 900, 0);

export class GunShop {
  open = false;
  readonly shops: Shop[] = [];
  /** something on the house (a mission): "pistol:muzzle:quiet" */
  gift = '';
  private el: HTMLDivElement;
  private set: THREE.Group | null = null;
  private wall: THREE.MeshBasicMaterial[] = [];
  private gun: THREE.Group | null = null;
  private size = 0.5;
  private tab = 0;
  private sel: WeaponId = 'pistol';
  private at: Shop | null = null;
  private note = '';
  private yaw = 0;
  private tilt = 0.12;
  private dist = 1;
  private drag = false;
  private spin = 0;
  private signs: THREE.MeshBasicMaterial;
  private marks: THREE.Mesh;

  constructor(private g: Game) {
    const faces: THREE.BufferGeometry[] = [], rings: THREE.BufferGeometry[] = [];
    for (const q of SHOPS) {
      const a = g.lot('shops_a', { x: q.near[0], z: q.near[1] }), b = g.lot('shops_b', { x: q.near[0], z: q.near[1] });
      const l = Math.hypot(a.x - q.near[0], a.z - q.near[1]) < Math.hypot(b.x - q.near[0], b.z - q.near[1]) ? a : b;
      if (this.shops.some((s) => Math.hypot(s.x - l.x, s.z - l.z) < 30)) continue;
      // (a row of units: ours is the middle one, or with four of them the one right of the middle)
      const ko = g.d.city.kits.buildings.objects.get(l.type)!, four = l.type === 'shops_a', wide = (ko.max.x - ko.min.x) / (four ? 4 : 3), ox = four ? wide / 2 : 0;
      const f = g.front(l, 1.7);
      f.x += Math.cos(l.rot) * ox;
      f.z -= Math.sin(l.rot) * ox;
      const s: Shop = { name: q.name, x: f.x, z: f.z, yaw: f.yaw };
      this.shops.push(s);
      const w = g.front(l, 0), m = new THREE.Matrix4().makeRotationY(l.rot).setPosition(w.x + Math.cos(l.rot) * ox, 0, w.z - Math.sin(l.rot) * ox);
      // a blade sign out over the pavement, lettered on both sides, and its bracket
      for (const side of [1, -1]) faces.push(uvs(new THREE.PlaneGeometry(1.5, 2.1), 0, 0.5, 0, 0.5).rotateY((side * Math.PI) / 2).translate(side * 0.07 - wide / 2 + 0.2, 5.35, 1.55).applyMatrix4(m));
      faces.push(uvs(new THREE.BoxGeometry(0.13, 2.16, 1.56), 0.52, 0.56, 0.02, 0.06).translate(-wide / 2 + 0.2, 5.35, 1.55).applyMatrix4(m), uvs(new THREE.BoxGeometry(0.06, 0.06, 1.6), 0.52, 0.56, 0.02, 0.06).translate(-wide / 2 + 0.2, 6.2, 0.8).applyMatrix4(m));
      // its name over the awning, where the last tenant's was
      const row = this.shops.length - 1;
      faces.push(uvs(new THREE.PlaneGeometry(wide - 0.72, 1.06), 0, 1, 1 - (row + 1) * 0.1, 1 - row * 0.1).translate(0, 3.95, 0.24).applyMatrix4(m), uvs(new THREE.BoxGeometry(wide - 0.7, 1.08, 0.1), 0.52, 0.56, 0.02, 0.06).translate(0, 3.95, 0.18).applyMatrix4(m));
      // a poster board by the door
      faces.push(uvs(new THREE.PlaneGeometry(1.5, 1.5), 0.5, 1, 0.25, 0.5).translate(1.9, 1.75, 0.12).applyMatrix4(m));
      rings.push(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 24, 1, true).translate(f.x, g.kerbY(f.x, f.z) + 0.25, f.z));
    }
    this.signs = new THREE.MeshBasicMaterial({ map: signPicture(this.shops.map((s) => s.name)) });
    const sign = new THREE.Mesh(mergeGeometries(faces), this.signs);
    sign.name = 'gunsigns';
    this.marks = new THREE.Mesh(mergeGeometries(rings), new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    for (const m of [sign, this.marks]) (m.matrixAutoUpdate = false), (m.frustumCulled = false), g.d.scene.add(m);

    this.el = document.createElement('div');
    this.el.id = 'sw-bench';
    this.el.innerHTML = `<style>
#sw-bench nav button { padding: 11px 0 12px; font-size: 14px; }
#sw-bench .guns { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding-top: 14px; }
#sw-bench .guns button { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; padding: 11px 12px; border: 1px solid rgba(255,255,255,.14); border-radius: 10px; background: rgba(255,255,255,.06); color: #fff; text-align: left; font: 700 15px/1.1 'Barlow', sans-serif; cursor: pointer; }
#sw-bench .guns button:hover { background: rgba(255,255,255,.15); }
#sw-bench .guns button.on { border-color: #ffd166; box-shadow: inset 0 0 0 1px #ffd166; }
#sw-bench .guns small { font: 700 13px/1 'Barlow Condensed', sans-serif; color: #7dffb0; white-space: nowrap; }
#sw-bench .guns .own small { color: #ffd166; } #sw-bench .guns .poor small { color: #ff8d80; } #sw-bench .guns .shut { opacity: .5; } #sw-bench .guns .shut small { color: inherit; }
#sw-bench .say { margin: 14px 0 0; padding: 0; color: rgba(255,255,255,.82); font: 500 15px/1.45 'Barlow', sans-serif; }
#sw-bench .line { margin: 8px 0 0; padding: 0; color: rgba(255,255,255,.66); font: 600 13.5px/1.4 'Barlow', sans-serif; }
#sw-bench .op em.why { display: block; width: auto; height: auto; margin: 0; }
#sw-bench .hint { margin: 7px 0 0; padding: 0; color: rgba(255,255,255,.7); font: 500 13.5px/1.35 'Barlow', sans-serif; }
#sw-bench footer button[disabled] { opacity: .45; cursor: default; }
</style><div class="view"></div><div class="side"></div>`;
    document.body.appendChild(this.el);
    const view = this.el.querySelector('.view') as HTMLElement;
    view.addEventListener('pointerdown', (e) => {
      this.drag = true;
      view.setPointerCapture(e.pointerId);
    });
    view.addEventListener('pointerup', () => (this.drag = false));
    view.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.yaw += e.movementX * 0.009;
      this.tilt = THREE.MathUtils.clamp(this.tilt + e.movementY * 0.006, -0.9, 0.9);
    });
    view.addEventListener('wheel', (e) => (this.dist = THREE.MathUtils.clamp(this.dist + Math.sign(e.deltaY) * 0.07, 0.55, 1.35)), { passive: true });
    this.el.addEventListener('click', (e) => this.click(e.target as HTMLElement));
  }

  nearest(x: number, z: number) {
    return this.shops.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) <= Math.hypot(b.x - x, b.z - z) ? a : b));
  }
  blips(): { x: number; z: number; kind: 'guns' }[] {
    return this.shops.map((s) => ({ x: s.x, z: s.z, kind: 'guns' as const }));
  }

  /** what E does at the door */
  foot(): string | null {
    const g = this.g, P = g.me.pos, s = this.nearest(P.x, P.z);
    if (Math.hypot(P.x - s.x, P.z - s.z) > 1.8) return null;
    if (g.police.level > 0) return 'Not with the police after you';
    if (g.input.hit('KeyE')) this.show(s);
    return `<kbd>E</kbd>${s.name}`;
  }

  // ------------------------------------------------------------------------------------------ in and out
  show(at: Shop | null = null) {
    const g = this.g;
    if (this.open || g.inCar || g.jets.flying || g.inCut || g.health <= 0) return;
    const go = () => {
      this.open = true;
      this.at = at;
      this.note = '';
      const w = g.arsenal.weapon;
      if (STOCK[w]) (this.sel = w), (this.tab = SHELVES.findIndex((q) => q.slot === WEAPONS[w].slot));
      if (this.gift) (this.sel = 'pistol'), (this.tab = 0);
      this.build();
      this.lay();
      this.yaw = 0;
      this.tilt = 0.12;
      this.dist = 1;
      this.el.classList.add('on');
      document.body.classList.add('sw-shop');
      document.exitPointerLock?.();
      this.draw();
    };
    g.audio.gun('reload', 0.7);
    g.homes.blink(go, 0.22);
  }
  close() {
    if (!this.open) return;
    this.open = false;
    this.el.classList.remove('on');
    document.body.classList.remove('sw-shop');
    if (this.set) this.set.visible = false;
    // (what was fitted goes out loaded)
    const A = this.g.arsenal, id = A.weapon, n = Math.min(A.stat(id).mag - A.clip[id], A.ammo[id]);
    if (n > 0) (A.clip[id] += n), (A.ammo[id] -= n);
    this.g.saveNow();
    this.g.relock();
  }

  // ------------------------------------------------------------------------------------------ the money
  private chapter() {
    return this.g.missions.next?.chapter ?? 3;
  }
  private price(id: WeaponId) {
    return inStory() ? (STOCK[id]?.[0] ?? 0) : 0;
  }
  private cost(id: WeaponId, p: Part, o: Option) {
    const k = `${id}:${p}:${o.id}`;
    if (!inStory() || this.g.arsenal.paid.has(k) || this.gift === k) return 0;
    const worth = STOCK[id]?.[0] ?? 2000;
    return Math.round((o.cost * THREE.MathUtils.clamp(Math.sqrt(worth / 2000), 0.6, 2.6)) / 10) * 10;
  }
  /** a box of ammunition: two magazines */
  private box(id: WeaponId) {
    const s = this.g.arsenal.stat(id), have = this.g.arsenal.ammo[id], thrown = s.slot === 8;
    const n = Math.max(0, Math.min(thrown ? 3 : Math.max(10, WEAPONS[id].mag * 2), s.max - have));
    return { n, cost: !inStory() ? 0 : thrown ? n * (STOCK[id]?.[0] ?? 100) : Math.max(5, Math.round(n * (ROUND[s.slot] ?? 2) * (id === 'heavysniper' ? 2 : 1))) };
  }
  private spend(n: number) {
    const g = this.g;
    if (g.money < n) {
      this.note = `You are ${cash(n - g.money)} short. Jobs, races and banks pay.`;
      g.audio.gun('click', 0.8);
      this.draw();
      return false;
    }
    g.money -= n;
    g.wallet.stats.spent += n;
    if (n) g.audio.burst('cash', 0.7);
    return true;
  }

  private click(t: HTMLElement) {
    const b = t.closest('button');
    if (!b || b.disabled) return;
    const d = b.dataset, A = this.g.arsenal, id = this.sel;
    if (d.tab) {
      this.tab = +d.tab;
      const list = this.shelf();
      if (!list.includes(this.sel)) this.sel = list.find((x) => A.has(x)) ?? list[0];
      this.lay();
      (this.el.querySelector('.body') as HTMLElement).scrollTop = 0;
      this.draw();
    } else if (d.gun) {
      this.sel = d.gun as WeaponId;
      this.lay();
      this.draw();
      this.g.audio.gun('click', 0.4);
    } else if (d.do === 'go') this.close();
    else if (d.do === 'buy') {
      if (A.has(id) && A.owned.has(id)) return;
      if (!this.spend(this.price(id))) return;
      A.buy(id);
      this.g.audio.gun('reload', 0.9);
      this.draw();
    } else if (d.do === 'ammo') {
      const x = this.box(id);
      if (!x.n || !this.spend(x.cost)) return;
      if (WEAPONS[id].slot === 8 && !A.has(id)) A.owned.add(id);
      A.give(id, x.n);
      this.g.audio.gun('reload', 0.6);
      this.draw();
    } else if (d.p) {
      const p = d.p as Part, o = GUN_PARTS[p].options.find((q) => q.id === d.i);
      const m: GunMods = { ...A.fitted[id] };
      if (!o) delete m[p];
      else {
        const c = this.cost(id, p, o), k = `${id}:${p}:${o.id}`;
        if (c && !this.spend(c)) return;
        A.paid.add(k);
        if (this.gift === k) this.gift = '';
        m[p] = o.id;
      }
      A.fit(id, m);
      A.select(id);
      this.lay();
      this.g.audio.gun(p === 'finish' ? 'spray' : 'wrench', 0.7);
      this.draw();
    }
  }

  // ------------------------------------------------------------------------------------------ the panel
  private shelf() {
    return (Object.keys(STOCK) as WeaponId[]).filter((id) => WEAPONS[id].slot === SHELVES[this.tab].slot);
  }
  private draw() {
    const g = this.g, A = g.arsenal, id = this.sel, s = A.stat(id), story = inStory(), own = A.has(id);
    const side = this.el.querySelector('.side') as HTMLElement, top = side.querySelector('.body')?.scrollTop ?? 0;
    const bar = (n: string, k: number) => `<div>${n}<u><i style="width:${Math.round(THREE.MathUtils.clamp(k, 0.04, 1) * 100)}%"></i></u></div>`;
    const ch = this.chapter(), shut = (x: WeaponId) => story && !A.has(x) && (STOCK[x]?.[1] ?? 1) > ch;
    const guns = this.shelf().map((x) => {
      const p = this.price(x), has = A.has(x), no = shut(x);
      return `<button data-gun="${x}" class="${x === id ? 'on' : ''}${has ? ' own' : no ? ' shut' : p > g.money ? ' poor' : ''}">${WEAPONS[x].name}<small>${has ? (story ? 'Yours' : '') : no ? `Chapter ${STOCK[x]![1]}` : cash(p)}</small></button>`;
    }).join('');
    let parts = '';
    if (own && canMod(WEAPONS[id])) {
      const m = A.fitted[id] ?? {};
      for (const p of PART_ORDER) {
        const opts = optionsFor(p, id, WEAPONS[id]);
        if (!opts.length) continue;
        const cur = opts.find((o) => o.id === m[p]);
        parts += `<h3>${GUN_PARTS[p].name}</h3><div class="op"><button data-p="${p}" data-i="" class="${cur ? '' : 'on'}">${GUN_PARTS[p].stock}</button>${opts.map((o) => {
          const c = this.cost(id, p, o), free = this.gift === `${id}:${p}:${o.id}`;
          return `<button data-p="${p}" data-i="${o.id}" title="${o.blurb}" class="${cur === o ? 'on' : ''}${c > g.money ? ' poor' : ''}">${o.hex !== undefined ? `<em style="background:#${o.hex.toString(16).padStart(6, '0')}"></em>` : ''}${o.name}${c ? `<b>${cash(c)}</b>` : free ? '<b>Paid for</b>' : ''}</button>`;
        }).join('')}</div>${p === 'finish' ? '' : `<p class="hint">${cur ? cur.blurb : opts.map((o) => `${o.name}: ${o.blurb.charAt(0).toLowerCase()}${o.blurb.slice(1)}`).join(' ')}</p>`}`;
      }
    }
    const heard = s.fire !== 'hit' ? '' : s.quiet ? 'Heard across a room' : 'Heard two streets away';
    const line = [s.mag > 1 ? `${s.mag} rounds` : '', s.reload && s.mag > 1 ? `${s.reload.toFixed(1)} s to reload` : '', heard, own && s.mag > 0 ? `You have ${A.clip[id] + A.ammo[id]}` : ''].filter(Boolean).join(' · ');
    const melee = s.fire === 'melee', x = this.box(id), thrown = s.slot === 8;
    const ammo = s.mag > 0 && (own || thrown) ? `<button data-do="ammo" ${x.n ? '' : 'disabled'}>${!x.n ? 'Full up' : thrown ? `${x.n} more` : `${x.n} rounds`}${x.n && x.cost ? ` · ${cash(x.cost)}` : ''}</button>` : '';
    const buy = own || thrown ? '' : shut(id) ? `<button class="go" disabled>In stock in chapter ${STOCK[id]![1]}</button>` : `<button class="go" data-do="buy" ${g.money < this.price(id) ? 'disabled' : ''}>${g.money < this.price(id) ? `${cash(this.price(id) - g.money)} short` : `Buy it · ${cash(this.price(id))}`}</button>`;
    side.innerHTML = `<header><h2>${this.at?.name ?? 'Your guns'}</h2><div class="cash">${story ? cash(g.money) : 'All yours'}</div></header>
<div class="stats">${bar('Damage', Math.pow((s.dmg * Math.max(1, s.pellets)) / 620, 0.55))}${bar('Speed', melee ? 0.35 / s.cycle : Math.pow(0.05 / Math.max(0.05, s.cycle), 0.5))}${bar('Accuracy', melee ? 0.04 : 1 - Math.pow(s.spread / 0.13, 0.5))}${bar('Control', 1 - Math.pow(Math.min(s.kick, 0.16) / 0.16, 0.6))}</div>
<nav>${SHELVES.map((t, i) => `<button data-tab="${i}" class="${i === this.tab ? 'on' : ''}">${t.name}</button>`).join('')}</nav>
<div class="body"><div class="guns">${guns}</div><p class="say"><b>${s.name}.</b> ${ABOUT[id] ?? ''}</p>${line ? `<p class="line">${line}</p>` : ''}${parts}</div>${this.note ? `<p>${this.note}</p>` : ''}<footer>${ammo}${buy}<button class="${buy ? '' : 'go'}" data-do="go">${buy ? 'Leave' : 'Done'}</button></footer>`;
    side.querySelector('.body')!.scrollTop = top;
    this.note = '';
  }

  // ------------------------------------------------------------------------------------------ the bench
  private build() {
    if (this.set) {
      this.set.visible = true;
      return;
    }
    const set = (this.set = new THREE.Group());
    set.position.copy(AT);
    const pic = (c: HTMLCanvasElement) => {
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      const m = new THREE.MeshBasicMaterial({ map: t, fog: false });
      this.wall.push(m);
      return m;
    };
    const back = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.6), pic(boardPicture()));
    back.position.set(0, 0.25, -1.5);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.4).rotateX(-Math.PI / 2), pic(benchPicture()));
    top.position.set(0, -0.34, -0.3);
    // (and its front, down to the floor)
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2), new THREE.MeshBasicMaterial({ color: 0x0d0a08, fog: false }));
    skirt.position.set(0, -1.34, 0.899);
    set.add(back, top, skirt);
    // the stock on the wall
    const A = this.g.arsenal;
    const rack: [WeaponId, number, number][] = [['ak', -1.75, 0.95], ['rifle', -0.72, 0.95], ['sniper', 0.5, 0.95], ['shotgun', -1.7, 0.6], ['smg', -0.75, 0.62], ['lmg', 0.45, 0.58], ['tommy', -1.75, 0.22], ['revolver', 0.75, 0.2], ['deagle', 1.2, 0.2], ['katana', -0.1, 1.28]];
    for (const [id, x, y] of rack) {
      const m = A.modelFor(id)?.clone(true);
      if (!m) continue;
      m.traverse((o) => (o.castShadow = false));
      m.getObjectByName('beam')?.removeFromParent();
      m.position.set(x, y, -1.44);
      m.rotation.y = Math.PI / 2;
      set.add(m);
    }
    this.g.d.scene.add(set);
  }
  /** the gun on the bench, as it is now */
  private lay() {
    this.gun?.removeFromParent();
    const src = this.g.arsenal.modelFor(this.sel);
    if (!src || !this.set) return;
    const m = src.clone(true);
    m.visible = true;
    m.position.set(0, 0, 0);
    m.quaternion.identity();
    m.getObjectByName('beam')?.removeFromParent();
    const b = new THREE.Box3().setFromObject(m), c = b.getCenter(new THREE.Vector3());
    m.position.copy(c).negate();
    const hub = new THREE.Group();
    hub.add(m);
    this.set.add(hub);
    this.gun = hub;
    this.size = Math.max(0.2, b.max.z - b.min.z, (b.max.y - b.min.y) * 1.5);
  }

  camera(dt: number) {
    const cam = this.g.d.camera, set = this.set;
    if (!set || !this.gun) return;
    // (the sun over your left shoulder, whatever the hour)
    const sun = this.g.d.sky.sunDir, turn = Math.atan2(sun.x, sun.z) + 0.75;
    set.rotation.y = turn;
    const k = 1 / Math.max(0.2, this.g.d.sky.exposure);
    for (const m of this.wall) m.color.setScalar(0.92 * k);
    this.spin += dt;
    this.gun.rotation.set(this.tilt, Math.PI / 2 + this.yaw + (this.drag ? 0 : Math.sin(this.spin * 0.45) * 0.28), 0, 'XYZ');
    set.updateMatrixWorld(true);
    const w = Math.min(404, innerWidth * 0.46) / innerWidth, half = Math.tan((17 * Math.PI) / 180), r = Math.max(0.42, (this.size * 0.5) / (half * cam.aspect * (1 - w) * 0.8)) * this.dist + 0.1;
    const off = r * half * cam.aspect * w;
    cam.fov = 34;
    cam.position.set(off, 0.1, r).applyMatrix4(set.matrixWorld);
    cam.lookAt(new THREE.Vector3(off, 0, 0).applyMatrix4(set.matrixWorld));
    cam.updateProjectionMatrix();
  }
  /** the lamp over the bench (the game's one spot light: nobody is driving) */
  light(s: THREE.SpotLight) {
    if (!this.set) return;
    s.position.set(-0.5, 1.1, 1.1).applyMatrix4(this.set.matrixWorld);
    s.target.position.copy(this.set.position);
    s.target.updateMatrixWorld();
    s.intensity = 7 / Math.max(0.2, this.g.d.sky.exposure);
  }

  update() {
    const night = this.g.d.sky.night;
    this.signs.color.setScalar(0.95 + night * 0.9);
    (this.marks.material as THREE.MeshBasicMaterial).opacity = 0.34 + 0.1 * Math.sin(performance.now() / 500);
  }
}

// ------------------------------------------------------------------------------------------ pictures
function uvs(g: THREE.BufferGeometry, u0: number, u1: number, v0: number, v1: number) {
  const a = g.attributes.uv;
  for (let i = 0; i < a.count; i++) a.setXY(i, u0 + (u1 - u0) * a.getX(i), v0 + (v1 - v0) * a.getY(i));
  return g;
}
function canvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!] as const;
}
/** top half: the five names, one over another. Below, left: the blade sign; right: the board by the door, and plain dark metal */
function signPicture(names: string[]) {
  const [c, x] = canvas(1024, 1440);
  x.fillStyle = '#15171c';
  x.fillRect(0, 0, 1024, 1440);
  x.save();
  x.translate(0, 720);
  const neon = (t: string, px: number, py: number, font: string, col: string) => {
    x.font = font;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.shadowColor = col;
    for (const b of [46, 22, 8]) (x.shadowBlur = b), (x.fillStyle = col), x.fillText(t, px, py);
    x.shadowBlur = 0;
    x.fillStyle = '#fff3e2';
    x.fillText(t, px, py);
  };
  x.strokeStyle = '#ff8a2a';
  x.lineWidth = 9;
  x.shadowColor = '#ff8a2a';
  x.shadowBlur = 24;
  x.strokeRect(26, 26, 460, 668);
  x.shadowBlur = 0;
  ['G', 'U', 'N', 'S'].forEach((l, i) => neon(l, 256, 120 + i * 158, "900 170px 'Barlow Condensed', 'Arial Narrow', sans-serif", '#ff3d2e'));
  // the board
  x.fillStyle = '#efe3c8';
  x.fillRect(536, 18, 470, 324);
  x.fillStyle = '#b3261e';
  x.fillRect(536, 18, 470, 78);
  x.fillStyle = '#fff6e4';
  x.font = "800 50px 'Barlow Condensed', sans-serif";
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('GUNS & AMMO', 771, 59);
  x.fillStyle = '#2a1c12';
  x.font = "700 37px 'Barlow Condensed', sans-serif";
  ['Suppressors fitted', 'Scopes, grips, barrels', 'Trade welcome', 'Ring for service'].forEach((t, i) => x.fillText(t, 771, 136 + i * 52));
  x.fillStyle = '#101216';
  x.fillRect(512, 360, 512, 360);
  x.restore();
  names.forEach((n, i) => {
    const y = i * 144;
    const bg = x.createLinearGradient(0, y, 0, y + 144);
    bg.addColorStop(0, '#23262e');
    bg.addColorStop(1, '#121419');
    x.fillStyle = bg;
    x.fillRect(0, y, 1024, 144);
    x.save();
    x.beginPath();
    x.rect(0, y, 1024, 144);
    x.clip();
    neon(n.toUpperCase(), 512, y + 76, "800 92px 'Barlow Condensed', 'Arial Narrow', sans-serif", '#ff7a1f');
    x.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** a pegboard wall under a lamp */
function boardPicture() {
  const [c, x] = canvas(2048, 1024);
  x.fillStyle = '#3d4a4c';
  x.fillRect(0, 0, 2048, 1024);
  x.fillStyle = 'rgba(8,14,16,.5)';
  for (let j = 14; j < 1024; j += 23) for (let i = 14; i < 2048; i += 23) x.beginPath(), x.arc(i, j, 2.6, 0, 7), x.fill();
  for (const j of [0, 700]) {
    const g = x.createLinearGradient(0, j, 0, j + 46);
    g.addColorStop(0, '#8a6238');
    g.addColorStop(1, '#5d3f22');
    x.fillStyle = g;
    x.fillRect(0, j, 2048, j ? 40 : 26);
  }
  const lamp = x.createRadialGradient(820, 330, 60, 820, 400, 1150);
  lamp.addColorStop(0, 'rgba(255,214,150,.34)');
  lamp.addColorStop(0.35, 'rgba(255,200,130,.08)');
  lamp.addColorStop(1, 'rgba(4,6,9,.86)');
  x.fillStyle = lamp;
  x.fillRect(0, 0, 2048, 1024);
  return c;
}
/** the bench top: boards, and a green mat on it */
function benchPicture() {
  const [c, x] = canvas(2048, 680);
  let r = 7;
  const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < 680; j += 85) {
    const l = 24 + rnd() * 7;
    x.fillStyle = `hsl(27 38% ${l}%)`;
    x.fillRect(0, j, 2048, 84);
    for (let k = 0; k < 60; k++) {
      x.fillStyle = `rgba(${rnd() < 0.5 ? '20,10,4' : '190,130,70'},${0.03 + rnd() * 0.07})`;
      x.fillRect(rnd() * 2048, j + rnd() * 80, 200 + rnd() * 700, 1 + rnd() * 2.5);
    }
    x.fillStyle = 'rgba(0,0,0,.6)';
    x.fillRect(0, j + 83, 2048, 2);
  }
  x.fillStyle = '#23443b';
  x.fillRect(500, 250, 1050, 350);
  x.strokeStyle = 'rgba(255,255,255,.12)';
  x.lineWidth = 3;
  x.strokeRect(512, 262, 1026, 326);
  const g = x.createRadialGradient(1000, 400, 60, 1000, 400, 1000);
  g.addColorStop(0, 'rgba(255,220,160,.2)');
  g.addColorStop(0.4, 'rgba(0,0,0,.05)');
  g.addColorStop(1, 'rgba(2,3,5,.84)');
  x.fillStyle = g;
  x.fillRect(0, 0, 2048, 680);
  return c;
}
