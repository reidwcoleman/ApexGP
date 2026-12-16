import * as THREE from 'three';
import type { Game } from './game';
import { CHAPTERS, MISSIONS } from './missions';
import { CAST } from './story';
import { cash } from './wallet';

/**
 * What to do next, always on the screen: a card with the story's next job (or the steps of the one you are on), a
 * pointer over the place itself with how far it is, a beam of light you can see over the roofs, and the way there on the
 * radar. J takes you straight to it.
 */
export interface Check {
  text: string;
  done?: boolean;
  now?: boolean;
}

const CSS = `
#hud .guide { position: absolute; left: 28px; top: 22px; width: 316px; padding: 13px 16px 14px; border-radius: 12px; background: rgba(14,17,24,.74); transition: opacity .3s; }
#hud .guide[hidden] { display: none; }
#hud .guide .ch { font: 700 13px/1.2 'Barlow', sans-serif; color: #ff9db0; }
#hud .guide .ti { margin-top: 3px; font: 800 23px/1.1 'Barlow', sans-serif; }
#hud .guide .wh { margin-top: 5px; font: 500 15px/1.35 'Barlow', sans-serif; color: #d9d3c7; }
#hud .guide .go { margin-top: 10px; font: 700 15px/1.2 'Barlow', sans-serif; }
#hud .guide kbd { display: inline-block; min-width: 18px; padding: 3px 7px; margin-right: 7px; border-radius: 5px; background: #ffd166; color: #2a1c08; font: 800 14px/1.1 'Barlow', sans-serif; text-align: center; }
#hud .guide ul { list-style: none; margin: 9px 0 0; padding: 0; }
#hud .guide li { display: flex; gap: 9px; padding: 3px 0; font: 600 15px/1.3 'Barlow', sans-serif; color: rgba(255,255,255,.5); }
#hud .guide li::before { content: ''; flex: none; width: 10px; height: 10px; margin-top: 4px; border-radius: 50%; border: 2px solid rgba(255,255,255,.4); box-sizing: border-box; }
#hud .guide li.now { color: #fff; }
#hud .guide li.now::before { border-color: #ffd166; background: #ffd166; }
#hud .guide li.done { color: #8df0a6; }
#hud .guide li.done::before { border-color: #8df0a6; background: #8df0a6; }
#hud .guide .bar { height: 5px; margin-top: 10px; border-radius: 3px; background: rgba(255,255,255,.18); overflow: hidden; }
#hud .guide .bar b { display: block; height: 100%; background: #ffd166; }
#hud .guide.quiet .wh, #hud .guide.quiet .go { display: none; }
#hud .pin { position: absolute; left: 0; top: 0; text-align: center; font: 800 15px/1.1 'Barlow', sans-serif; text-shadow: 0 1px 5px rgba(0,0,0,.9); will-change: transform; }
#hud .pin[hidden] { display: none; }
#hud .pin i { display: block; width: 18px; height: 18px; margin: 0 auto 5px; border-radius: 5px; transform: rotate(45deg); border: 3px solid #14181f; box-sizing: content-box; }
#hud .pin span { display: block; font: 700 14px/1.1 'Barlow Condensed', sans-serif; opacity: .95; }
#hud .toast { top: auto; bottom: 290px; }
#hud.flying .toast { top: 22px; bottom: auto; }
#hud .obj kbd, #hud .toast kbd { display: inline-block; padding: 1px 7px; border-radius: 4px; background: #fff; color: #14181f; font: 800 .8em/1.3 'Barlow', sans-serif; text-shadow: none; }
`;

export interface Aim {
  x: number;
  z: number;
  y?: number;
  label: string;
  color: string;
  /** a beam of light over it */
  beam: boolean;
}

export class Guide {
  private card: HTMLDivElement;
  private pin: HTMLDivElement;
  private beam: THREE.Mesh;
  private shown = '';
  private t = 0;
  private calm = 0;
  private v = new THREE.Vector3();

  constructor(private g: Game) {
    const s = document.createElement('style');
    s.textContent = CSS;
    document.head.appendChild(s);
    this.card = document.createElement('div');
    this.card.className = 'guide';
    this.card.hidden = true;
    this.pin = document.createElement('div');
    this.pin.className = 'pin';
    this.pin.hidden = true;
    this.pin.innerHTML = '<i></i><b></b><span></span>';
    g.hud.root.append(this.card, this.pin);
    const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0), n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.fill(geo.attributes.position.getY(i) > 0.5 ? 0 : 1, i * 3, i * 3 + 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.beam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff5d8f, vertexColors: true, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.beam.scale.set(1.1, 90, 1.1);
    this.beam.visible = false;
    this.beam.frustumCulled = false;
    g.d.scene.add(this.beam);
  }

  /** where the next thing to do is */
  aim(): Aim | null {
    const g = this.g;
    if (g.homes.inside || g.extras.racing || g.jets.flying) return null;
    const bank = g.banks.aim();
    if (bank && (!g.missions.active || g.banks.plan?.story)) return { ...bank, y: g.banks.job && !g.banks.job.out ? 1.5 : 2.2, color: '#ffd166', beam: !g.banks.job };
    if (g.missions.active) return g.markerOn ? { x: g.markerPos.x, z: g.markerPos.z, y: 2.3, label: '', color: '#ffd166', beam: true } : null;
    if (g.banks.job) return null;
    if (g.extras.waypoint) return { x: g.extras.waypoint.x, z: g.extras.waypoint.z, y: 2, label: '', color: '#c78bff', beam: true };
    const sp = g.missions.startPoint();
    return sp ? { x: sp.x, z: sp.z, y: 2.4, label: CAST[g.missions.next!.giver]?.name ?? '', color: '#ff7d9c', beam: true } : null;
  }

  /** straight to the next job */
  jump() {
    const g = this.g, ms = g.missions.next;
    if (!ms || g.missions.active || g.story.cut) return;
    if (g.police.level > 0) return g.hud.toast('Lose the police first.', 3);
    if (g.banks.job) return g.hud.toast('Finish the robbery first.', 3);
    if (g.health <= 0 || g.jets.flying) return;
    g.homes.blink(() => {
      g.extras.eject();
      g.startMission(ms);
    }, 0.45);
  }

  update(dt: number) {
    const g = this.g, P = g.player.pos, cam = g.d.camera;
    if (g.input.hit('KeyJ') && !g.phone.open) this.jump();
    const a = g.story.cut || g.garage.open || g.shop.open ? null : this.aim();
    // ---------------- the pointer
    this.beam.visible = !!a?.beam && Math.hypot(a.x - P.x, a.z - P.z) > 14;
    if (this.beam.visible) {
      this.beam.position.set(a!.x, 0, a!.z);
      const d = Math.hypot(a!.x - cam.position.x, a!.z - cam.position.z), w = 0.7 + Math.min(3.4, d * 0.008);
      this.beam.scale.set(w, 70 + d * 0.12, w);
      const m = this.beam.material as THREE.MeshBasicMaterial;
      m.color.set(a!.color);
      m.opacity = (0.28 + 0.08 * Math.sin(performance.now() / 420)) * (1 + g.d.sky.night * 0.5);
    }
    this.pin.hidden = !a;
    if (a) {
      const W = innerWidth, H = innerHeight, v = this.v.set(a.x, g.groundY(a.x, a.z) + (a.y ?? 2) + 0.6, a.z), d = Math.hypot(a.x - P.x, a.z - P.z);
      v.applyMatrix4(cam.matrixWorldInverse);
      const behind = v.z > -0.1;
      v.applyMatrix4(cam.projectionMatrix);
      let x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      const mx = 62, top = 92, bot = H - 84;
      if (behind) {
        // off the edge on the side it is round
        const s = Math.atan2(a.x - cam.position.x, a.z - cam.position.z) - Math.atan2(-cam.matrixWorld.elements[8], -cam.matrixWorld.elements[10]);
        x = Math.sin(s) > 0 ? mx : W - mx;
        y = H * 0.5;
      }
      const off = behind || x < mx || x > W - mx || y < top || y > bot;
      x = THREE.MathUtils.clamp(x, mx, W - mx);
      y = THREE.MathUtils.clamp(y, top, bot);
      // (not over the card)
      if (off && x < 370 && y < 260) y = 260;
      this.pin.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      this.pin.style.opacity = d < 4 ? '0' : '1';
      const key = `${a.label}|${a.color}|${d < 1000 ? Math.round(d / (d > 100 ? 5 : 1)) : d.toFixed(0)}`;
      if (key !== this.pinKey) {
        this.pinKey = key;
        (this.pin.children[0] as HTMLElement).style.background = a.color;
        this.pin.children[1].textContent = a.label;
        this.pin.children[2].textContent = d < 1000 ? `${Math.round(d / (d > 100 ? 5 : 1)) * (d > 100 ? 5 : 1)} m` : `${(d / 1000).toFixed(1)} km`;
      }
    }
    // ---------------- the card
    if ((this.t -= dt) > 0) return;
    this.t = 0.2;
    const m = g.missions, plan = g.banks.job || g.banks.plan ? g.banks.checks() : null;
    let html = '';
    const n = m.index, ms = m.next;
    if (g.homes.inside || g.jets.flying || g.extras.racing) html = '';
    else if (m.active && !(plan && g.banks.plan?.story)) {
      const at = m.progress;
      html = `<div class="ch">Chapter ${['', 'one', 'two', 'three', 'four'][m.active.chapter]}: ${CHAPTERS[m.active.chapter]}</div><div class="ti">${m.active.title}</div><div class="bar"><b style="width:${Math.round(at * 100)}%"></b></div>`;
    } else if (plan) html = `<div class="ch">${plan.head}</div><div class="ti">${plan.title}</div><ul>${plan.checks.map((c) => `<li class="${c.done ? 'done' : c.now ? 'now' : ''}">${c.text}</li>`).join('')}</ul>`;
    else if (ms) {
      const sp = m.startPoint()!, d = Math.hypot(sp.x - P.x, sp.z - P.z), who = CAST[ms.giver]?.name ?? '';
      html = `<div class="ch">Story ${n + 1} of ${MISSIONS.length}: ${CHAPTERS[ms.chapter]}</div><div class="ti">${ms.title}</div><div class="wh">${ms.hook ?? `${who} has work for you.`} Pays ${cash(ms.reward)}.</div><div class="go"><kbd>J</kbd>Start it now${d > 30 ? ', or follow the pink light' : ''}</div>`;
    }
    // (out of the way while the bullets fly)
    this.calm = g.police.level > 0 || g.aiming ? 3 : Math.max(0, this.calm - 0.2);
    this.card.classList.toggle('quiet', this.calm > 0 && !plan);
    if (html === this.shown) return;
    this.shown = html;
    this.card.hidden = !html;
    this.card.innerHTML = html;
  }
  private pinKey = '';
}
