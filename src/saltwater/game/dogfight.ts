import * as THREE from 'three';
import type { Game } from './game';
import type { Jet, Jets } from './jet';

/**
 * Dogfights: take a fighter up from the airport and bandits come for you, five waves of them, the last led by the
 * Red Pelican. They fly the same aeroplane you do (jet.ts), by the same rules: they get on your tail, lead their
 * shots, break hard when you get on theirs, and from the third wave they carry missiles. X drops flares.
 */

interface Bandit {
  j: Jet;
  hp: number;
  max: number;
  /** 0..1: how well it turns, shoots and looks behind it */
  skill: number;
  ace: boolean;
  mode: 'hunt' | 'break' | 'extend';
  t: number;
  side: number;
  gunT: number;
  burst: number;
  mslT: number;
  flares: number;
  /** seconds chasing you round in a circle with neither getting anywhere */
  stale: number;
  el: HTMLDivElement;
}
interface Missile { mesh: THREE.Object3D; pos: THREE.Vector3; vel: THREE.Vector3; t: number; blind: boolean }
interface Flare { pos: THREE.Vector3; vel: THREE.Vector3; t: number }

const WAVES: { n: number; skill: number; ace?: boolean; name: string }[] = [
  { n: 1, skill: 0.3, name: 'One bandit, coming in' },
  { n: 2, skill: 0.42, name: 'Two of them' },
  { n: 2, skill: 0.6, name: 'These two have missiles' },
  { n: 3, skill: 0.68, name: 'A whole flight' },
  { n: 3, skill: 0.8, ace: true, name: 'The Red Pelican' },
];
const SAVE = 'saltwater.dogfight.v1';

export class Dogfight {
  foes: Bandit[] = [];
  private wave = -1;
  /** how many waves this time (a mission has fewer) */
  private most = WAVES.length;
  /** the last one was won */
  beat = false;
  private next = 0;
  private airT = 0;
  /** beaten (or lost) on this flight: no more until the next take-off */
  private over = false;
  private shot = 0;
  private won = 0;
  private missiles: Missile[] = [];
  private flares: Flare[] = [];
  private flareT = 0;
  private beepT = 0;
  lock: { b: Bandit; t: number } | null = null;
  private root: HTMLDivElement;
  private warn: HTMLDivElement;
  best = 0;
  private readonly v = new THREE.Vector3();
  private readonly f = new THREE.Vector3();

  constructor(private g: Game, private jets: Jets) {
    const css = document.createElement('style');
    css.textContent = `
#sw-df { position: fixed; inset: 0; z-index: 11; pointer-events: none; display: none; font: 800 13px/1 'Barlow Condensed', 'Barlow', sans-serif; letter-spacing: .04em; }
#sw-df .b { position: absolute; left: 0; top: 0; width: 44px; height: 44px; margin: -22px 0 0 -22px; color: #ff6b5b; text-shadow: 0 1px 2px #000; will-change: transform; }
#sw-df .b::before { content: ''; position: absolute; inset: 0; border: 2px solid currentColor; clip-path: polygon(0 0, 30% 0, 30% 12%, 70% 12%, 70% 0, 100% 0, 100% 30%, 88% 30%, 88% 70%, 100% 70%, 100% 100%, 70% 100%, 70% 88%, 30% 88%, 30% 100%, 0 100%, 0 70%, 12% 70%, 12% 30%, 0 30%); }
#sw-df .b span { position: absolute; left: 50%; top: 50px; transform: translateX(-50%); white-space: nowrap; }
#sw-df .b u { position: absolute; left: 4px; right: 4px; top: -9px; height: 4px; background: rgba(0,0,0,.5); border-radius: 2px; overflow: hidden; }
#sw-df .b u i { display: block; height: 100%; background: #ff6b5b; }
#sw-df .b.ace { color: #ffb02e; } #sw-df .b.ace u i { background: #ffb02e; }
#sw-df .b.lock { color: #fff36b; }
#sw-df .b.locked { color: #ff2d2d; } #sw-df .b.locked::after { content: 'LOCK'; position: absolute; left: 50%; top: -26px; transform: translateX(-50%); }
#sw-df .b.off { width: 0; height: 0; } #sw-df .b.off::before { inset: auto; left: -11px; top: -11px; border: 0; width: 22px; height: 22px; background: currentColor; clip-path: polygon(50% 0, 100% 100%, 50% 74%, 0 100%); transform: rotate(var(--a)); }
#sw-df .b.off u { display: none; } #sw-df .b.off span { top: 16px; }
#sw-dfw { position: fixed; left: 50%; top: 23%; transform: translateX(-50%); z-index: 12; padding: 8px 18px; border-radius: 6px; background: rgba(190,0,0,.75); color: #fff; font: 800 24px/1 'Barlow Condensed', sans-serif; letter-spacing: .14em; pointer-events: none; display: none; }
#sw-dfw small { display: block; margin-top: 5px; text-align: center; font: 700 13px/1 'Barlow', sans-serif; letter-spacing: .04em; }
`;
    document.head.appendChild(css);
    this.root = document.createElement('div');
    this.root.id = 'sw-df';
    this.warn = document.createElement('div');
    this.warn.id = 'sw-dfw';
    this.warn.innerHTML = 'MISSILE<small>X for flares, and turn hard</small>';
    document.body.append(this.root, this.warn);
    try {
      this.best = JSON.parse(localStorage.getItem(SAVE) ?? '{}').best ?? 0;
    } catch {
      /* none yet */
    }
  }

  get on() {
    return this.wave >= 0;
  }

  /** start one now (the chat) */
  begin(waves = WAVES.length) {
    if (this.on || !this.jets.piloted) return;
    this.most = waves;
    this.beat = false;
    this.over = false;
    this.shot = this.won = 0;
    this.wave = 0;
    this.next = 0.8;
    this.g.hud.banner('BANDITS INBOUND', `${['', 'One wave', 'Two waves', 'Three waves', 'Four waves', 'Five waves'][waves]}. LMB cannon, RMB missile, X flares`, '#ff6b5b', 4, true);
    this.g.audio.gun('alarm', 1);
  }

  /** out of it: landed, shot down, or the last one beaten */
  end(win = false) {
    const g = this.g;
    if (this.on) {
      const reached = this.wave + (win ? 1 : 0);
      if (reached > this.best) {
        this.best = reached;
        try {
          localStorage.setItem(SAVE, JSON.stringify({ best: reached }));
        } catch {
          /* private mode */
        }
      }
      if (win) {
        const bonus = this.most === WAVES.length ? 15000 : 0;
        if (bonus) g.pay(bonus);
        g.hud.banner('ACE', `${this.shot} shot down · +$${(this.won + bonus).toLocaleString()}`, '#ffd166', 6, true);
      } else if (this.shot) g.hud.toast(`Dogfight over: <b>${this.shot}</b> shot down, $${this.won.toLocaleString()} earned.`, 5);
    }
    for (const b of this.foes) {
      b.j.mesh.removeFromParent();
      b.el.remove();
    }
    for (const m of this.missiles) m.mesh.removeFromParent();
    this.foes = [];
    this.missiles = [];
    this.flares = [];
    this.wave = -1;
    this.over = true;
    this.lock = null;
    this.root.style.display = 'none';
    this.warn.style.display = 'none';
    g.hud.objective('');
  }

  private spawn(i: number, n: number, skill: number, ace: boolean) {
    const g = this.g, p = this.jets.piloted!;
    const f = this.f.set(0, 0, 1).applyQuaternion(p.q).setY(0).normalize();
    const side = new THREE.Vector3(f.z, 0, -f.x);
    const at = p.pos.clone().addScaledVector(f, 1150 + i * 90).addScaledVector(side, (i - (n - 1) / 2) * 150);
    at.y = Math.max(170, p.pos.y + 40 + Math.random() * 90);
    const j = this.jets.make(at, Math.atan2(-f.x, -f.z), ace ? 'ace' : 'bandit');
    j.speed = 105;
    j.throttle = 0.9;
    const el = document.createElement('div');
    el.className = `b${ace ? ' ace' : ''}`;
    el.innerHTML = '<u><i></i></u><span></span>';
    this.root.appendChild(el);
    const max = ace ? 420 : 120 + skill * 90;
    this.foes.push({ j, hp: max, max, skill: ace ? 0.97 : skill, ace, mode: 'hunt', t: 0, side: i % 2 ? 1 : -1, gunT: 0, burst: 0, mslT: 9 + Math.random() * 8, flares: ace ? 4 : skill > 0.5 ? 1 : 0, stale: 0, el });
    void g;
  }

  /** one of yours hit it */
  hit(b: Bandit, n: number) {
    const g = this.g;
    if (b.hp <= 0) return;
    b.hp -= n;
    g.arsenal.hitT = 0.15;
    if (b.mode !== 'break' && Math.random() < b.skill * 0.5) this.breakOff(b);
    if (b.hp > 0) return;
    // going down: in a ball of fire, or trailing one all the way to the ground
    this.shot++;
    const pay = b.ace ? 5000 : 800 + this.wave * 400;
    this.won += pay;
    g.pay(pay);
    g.market.planeDown();
    g.fx.explode(b.j.pos, 2.4);
    g.fx.debris(b.j.pos, [0.3, 0.3, 0.32], 40);
    const d = b.j.pos.distanceTo(g.d.camera.position);
    g.audio.burst('boom', 1, d * 0.2);
    g.shake = Math.max(g.shake, Math.max(0, 0.7 - d / 500));
    b.el.remove();
    this.foes.splice(this.foes.indexOf(b), 1);
    if (this.lock?.b === b) this.lock = null;
    b.j.empty = true;
    b.j.burning = true;
    this.jets.list.push(b.j);
    g.hud.banner(b.ace ? 'RED PELICAN DOWN' : 'SPLASH ONE', `+$${pay.toLocaleString()}`, '#ffd166', 2, true);
    if (this.foes.length) return;
    this.wave++;
    if (this.wave >= this.most) {
      this.wave = this.most - 1;
      this.beat = true;
      this.end(true);
    } else {
      this.next = 5;
      this.jets.mend(45);
    }
  }

  private breakOff(b: Bandit) {
    b.mode = 'break';
    b.t = 1.4 + Math.random() * 1.6;
    b.side = Math.random() < 0.5 ? 1 : -1;
  }

  // ------------------------------------------------------------------ how they fly
  private think(b: Bandit, dt: number, p: Jet) {
    const g = this.g, j = b.j, fx = g.fx;
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(j.q), pf = new THREE.Vector3(0, 0, 1).applyQuaternion(p.q);
    const to = p.pos.clone().sub(j.pos), d = to.length() || 1;
    to.divideScalar(d);
    const off = Math.acos(THREE.MathUtils.clamp(fwd.dot(to), -1, 1));
    // is it you behind it?
    const tailed = d < 650 && pf.dot(to) < -0.93 && fwd.dot(to) < 0.1;
    b.t -= dt;
    if (b.mode !== 'hunt' && b.t <= 0) b.mode = 'hunt';
    if (b.mode === 'hunt') {
      if (tailed && Math.random() < dt * (0.4 + b.skill * 1.6)) this.breakOff(b);
      else if (d < 150 && off < 1.2) {
        b.mode = 'extend';
        b.t = 1.6 + Math.random();
      }
    }
    // round and round: it gives up the turn first and runs for it, straight ahead of your guns for a moment
    b.stale = b.mode === 'hunt' && d < 480 && off > 0.45 ? b.stale + dt : Math.max(0, b.stale - dt * 2);
    if (b.stale > 5 + b.skill * 4) {
      b.stale = 0;
      b.mode = 'extend';
      b.t = 3.2;
    }
    const aim = new THREE.Vector3();
    if (b.mode === 'break') {
      const s = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      aim.copy(fwd).addScaledVector(s, b.side * 1.6).addScaledVector(new THREE.Vector3(0, 1, 0), Math.sin(b.t * 2.2 + b.side) * 0.8);
    } else if (b.mode === 'extend') aim.copy(fwd).setY(0.16).normalize();
    else aim.copy(p.pos).addScaledVector(pf, p.speed * (d / 900) * b.skill).sub(j.pos);
    aim.normalize();
    // not into the ground, not into the towers
    const gy = Math.max(0, g.groundY(j.pos.x, j.pos.z));
    const low = g.d.city.map.zoneAt(j.pos.x, j.pos.z) === 'downtown' ? 210 : 85;
    const h = j.pos.y - gy + fwd.y * j.speed * 1.6;
    if (h < low) aim.y = Math.max(aim.y, 0.25 + (low - h) / 110);
    if (j.pos.y > 1500) aim.y = Math.min(aim.y, -0.2);
    aim.normalize();
    const burner = d > 700 || b.mode === 'break';
    j.throttle = b.mode === 'hunt' && d < 420 && off < 0.5 ? THREE.MathUtils.clamp(0.6 + (p.speed - j.speed) * 0.05, 0.35, 1) : 1;
    this.jets.fly(j, dt, aim, 0, burner && j.speed < 140, 0.5 + b.skill * 0.42);
    if (j.dead) return;
    if (b.hp < b.max * 0.5) fx.trail(j.pos.clone().addScaledVector(fwd, -5), 1.6, b.hp < b.max * 0.25 ? 0.12 : 0.4);
    // guns: short bursts when the nose is on you
    b.gunT -= dt;
    if (off < 0.11 && d < 620 && b.mode === 'hunt') {
      if (b.burst <= 0 && b.gunT <= 0) b.burst = 0.45 + b.skill * 0.6;
    }
    if (b.burst > 0) {
      b.burst -= dt;
      if (b.burst <= 0) b.gunT = 1.5 - b.skill * 0.8;
      if (b.gunT <= 0) {
        b.gunT = 0.07;
        const from = new THREE.Vector3(0.9, 0.2, 4.6).applyQuaternion(j.q).add(j.pos);
        const miss = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(26 - b.skill * 12);
        const good = off < 0.1 && Math.random() < (0.12 + b.skill * 0.2) * (1 - d / 900);
        fx.tracer(from, good ? p.pos : p.pos.clone().add(miss).addScaledVector(to, 90));
        fx.muzzle(from, fwd);
        g.audio.gun('cannon', 0.6, d * 0.35);
        if (good) this.jets.hurt(4, p.pos);
      }
    }
    // a missile now and then
    b.mslT -= dt;
    if (b.skill > 0.55 && b.mslT <= 0 && off < 0.3 && d > 320 && d < 1300 && !this.missiles.length) {
      b.mslT = b.ace ? 9 : 16 + Math.random() * 8;
      const mesh = this.jets.missileMesh();
      const pos = j.pos.clone().addScaledVector(fwd, 3);
      mesh.position.copy(pos);
      mesh.userData.far = true;
      g.d.scene.add(mesh);
      this.missiles.push({ mesh, pos, vel: fwd.clone().multiplyScalar(j.speed + 40), t: 0, blind: false });
      g.audio.gun('launch', 0.8, d * 0.2);
    }
    if (d > 4200) {
      // lost each other: it comes back in from ahead
      j.pos.copy(p.pos).addScaledVector(pf, 1500).setY(Math.max(200, p.pos.y));
      j.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-pf.x, -pf.z));
    }
  }

  private dropFlares(at: THREE.Vector3, q: THREE.Quaternion, sp: number) {
    const b = new THREE.Vector3(0, -0.25, -1).applyQuaternion(q), s = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
    for (let k = 0; k < 8; k++) this.flares.push({ pos: at.clone(), vel: b.clone().multiplyScalar(14).addScaledVector(s, (k - 3.5) * 8).add(new THREE.Vector3(0, 0, 1).applyQuaternion(q).multiplyScalar(sp * 0.55)), t: Math.random() * 0.2 });
  }

  /** a missile of yours is close behind this one */
  dodge(b: Bandit): boolean {
    if (b.flares <= 0 || Math.random() > 0.5) return false;
    b.flares--;
    this.dropFlares(b.j.pos, b.j.q, b.j.speed);
    this.breakOff(b);
    return true;
  }

  // ------------------------------------------------------------------ every frame
  update(dt: number) {
    const g = this.g, p = this.jets.piloted;
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i];
      f.t += dt;
      f.vel.multiplyScalar(1 - dt * 0.9);
      f.vel.y -= 9.8 * dt;
      f.pos.addScaledVector(f.vel, dt);
      g.fx.sparkle(f.pos, new THREE.Color(3, 2, 1), 1.1);
      if (Math.random() < 0.5) g.fx.trail(f.pos, 0.8, 0.9);
      if (f.t > 2.6) this.flares.splice(i, 1);
    }
    if (!p) {
      this.airT = 0;
      if (this.on) this.end();
      this.over = false;
      return;
    }
    if (p.grounded) {
      this.airT = 0;
      if (this.on && p.speed < 20) this.end();
      if (!this.on) this.over = false;
      return;
    }
    this.airT += dt;
    this.flareT -= dt;
    if (g.input.hit('KeyX') && this.flareT <= 0) {
      this.flareT = 4;
      this.dropFlares(p.pos, p.q, p.speed);
      g.audio.gun('whoosh', 0.6, 0);
      for (const m of this.missiles) if (Math.random() < 0.85) m.blind = true;
    }
    if (!this.on) {
      if (!this.over && !g.missions.active && !g.apocalypse.active) {
        if (this.airT > 9 && p.pos.y > 70) this.begin();
        else if (this.airT > 1 && this.airT < 1 + dt * 1.5) g.hud.toast('You have company on the radar. <b>Get some height.</b>', 5);
      }
      return;
    }
    // the next wave
    const W = WAVES[this.wave];
    if (!this.foes.length) {
      this.next -= dt;
      g.hud.objective(`Wave ${this.wave + 1} of ${this.most} in <em>${Math.max(1, Math.ceil(this.next))}</em>`);
      if (this.next <= 0) {
        for (let i = 0; i < W.n; i++) this.spawn(i, W.n, W.skill, !!W.ace && i === 0);
        g.hud.banner(W.ace ? 'RED PELICAN' : `WAVE ${this.wave + 1}`, W.name, '#ff6b5b', 3, true);
        g.audio.gun('alarm', 0.8);
      }
    } else g.hud.objective(`Wave ${this.wave + 1} of ${this.most} · <em>${this.foes.length}</em> left · ${this.shot} down`);
    for (const b of [...this.foes]) {
      this.think(b, dt, p);
      if (b.j.dead) this.hit(b, 9999); // (flew into something: it still counts)
    }
    if (!this.on) return;
    // their missiles
    const pv = this.v;
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i];
      m.t += dt;
      const sp = Math.min(215, m.vel.length() + 120 * dt);
      const dir = m.vel.clone().normalize();
      if (!m.blind) {
        const want = pv.copy(p.pos).sub(m.pos).normalize();
        const a = Math.acos(THREE.MathUtils.clamp(dir.dot(want), -1, 1));
        if (a > 1.3) m.blind = true; // (you've turned inside it)
        else if (a > 1e-3) dir.lerp(want, Math.min(1, (1.15 * dt) / a)).normalize();
      }
      m.vel.copy(dir).multiplyScalar(sp);
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      m.mesh.lookAt(pv.copy(m.pos).add(dir));
      g.fx.flame(m.pos.clone().addScaledVector(dir, -1.2), dir, 1.2);
      g.fx.trail(m.pos, 1.3, 0.9);
      const near = m.pos.distanceTo(p.pos) < 8;
      if (near || m.t > 8 || m.pos.y < Math.max(0, g.groundY(m.pos.x, m.pos.z))) {
        g.fx.explode(m.pos, near ? 1.3 : 0.8);
        g.audio.burst('boom', 0.9, near ? 0 : m.pos.distanceTo(g.d.camera.position) * 0.3);
        if (near) this.jets.hurt(34, m.pos);
        m.mesh.removeFromParent();
        this.missiles.splice(i, 1);
        if (!this.on) return;
      }
    }
    const inbound = this.missiles.some((m) => !m.blind);
    this.warn.style.display = inbound ? 'block' : 'none';
    this.beepT -= dt;
    if (inbound && this.beepT <= 0) {
      this.beepT = 0.16;
      g.audio.gun('beep', 0.7);
    }
    this.aimLock(dt, p);
  }

  /** the missile's seeker: hold the nose near one and it locks */
  private aimLock(dt: number, p: Jet) {
    const f = this.f.set(0, 0, 1).applyQuaternion(p.q);
    let best: Bandit | null = null, bs = 0.36;
    for (const b of this.foes) {
      this.v.copy(b.j.pos).sub(p.pos);
      const d = this.v.length();
      const a = Math.acos(THREE.MathUtils.clamp(this.v.dot(f) / (d || 1), -1, 1));
      if (d < 1700 && a < bs) {
        bs = a;
        best = b;
      }
    }
    if (!best) this.lock = null;
    else if (this.lock?.b === best) {
      const was = this.lock.t;
      this.lock.t += dt;
      if (was < 0.7 && this.lock.t >= 0.7) this.g.audio.gun('lock', 0.8);
      else if (this.lock.t < 0.7 && Math.floor(was * 8) !== Math.floor(this.lock.t * 8)) this.g.audio.gun('beep', 0.25);
    } else this.lock = { b: best, t: 0 };
  }
  get locked(): Bandit | null {
    return this.lock && this.lock.t > 0.7 ? this.lock.b : null;
  }

  /** the brackets on them (once the camera is where it will be drawn from) */
  draw() {
    const p = this.jets.piloted;
    if (!p || !this.on) return;
    const cam = this.g.d.camera, W = innerWidth, H = innerHeight;
    cam.updateMatrixWorld();
    this.root.style.display = 'block';
    for (const b of this.foes) {
      const d = b.j.pos.distanceTo(p.pos);
      const q = this.v.copy(b.j.pos).applyMatrix4(cam.matrixWorldInverse);
      const ahead = q.z < 0;
      const s = this.f.copy(b.j.pos).project(cam);
      let x = ((s.x + 1) / 2) * W, y = ((1 - s.y) / 2) * H;
      const on = ahead && x > 30 && x < W - 30 && y > 30 && y < H - 30;
      if (!on) {
        const a = Math.atan2(-q.y, q.x), r = Math.min(W, H) * 0.36;
        x = W / 2 + Math.cos(a) * r;
        y = H / 2 + Math.sin(a) * r;
        b.el.style.setProperty('--a', `${(a * 180) / Math.PI + 90}deg`);
      }
      const c = b.el.classList;
      c.toggle('off', !on);
      c.toggle('lock', this.lock?.b === b && this.lock.t <= 0.7);
      c.toggle('locked', this.locked === b);
      b.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      (b.el.firstChild!.firstChild as HTMLElement).style.width = `${Math.max(0, (b.hp / b.max) * 100)}%`;
      b.el.lastChild!.textContent = `${b.ace ? 'PELICAN ' : ''}${Math.round(d)} m`;
    }
  }
}
