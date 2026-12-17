import * as THREE from 'three';
import type { Game } from './game';
import type { Lot } from '../world/map';
import type { Box } from '../physics/collide';
import { Human, randomLook } from '../entities/human';
import { LITE, L } from '../lite/lite';
import { rng } from '../world/map';
import { cash } from './wallet';

/**
 * The casinos on the Sapphire Strip: walk in off the street and play at real tables. Each has a neon sign and a lit
 * canopy outside; inside (a room hung far out over the sea, like the homes) there is a carpeted floor of slot banks,
 * blackjack and roulette tables with dealers, a high-limit table, a bar and the cashier's cage, and a crowd playing.
 * The games themselves are the phone's (phoneapps.ts), opened at the table with the casino's own limits.
 */

export interface CasinoSpec {
  id: string;
  name: string;
  short: string;
  lot: string;
  near: [number, number];
  /** carpet, carpet pattern, wall, neon, trim */
  theme: { carpet: string; motif: string; wall: string; neon: string; glow: string; trim: string };
}
export const CASINOS: CasinoSpec[] = [
  { id: 'pelican', name: 'Lucky Pelican Casino', short: 'Lucky Pelican', lot: 'tower_b', near: [108, 1848], theme: { carpet: '#4a0d1a', motif: '#c9973a', wall: '#5e1424', neon: '#ff4f8b', glow: '#ff9fc0', trim: '#d4a548' } },
  { id: 'conch', name: 'The Golden Conch', short: 'Golden Conch', lot: 'deco_a', near: [112, 2072], theme: { carpet: '#0d2f3a', motif: '#d6a84a', wall: '#123f4a', neon: '#3fe0d0', glow: '#b6fff6', trim: '#d9b25a' } },
];

/** where the room hangs (off the map, over open sea), and its size */
const AT = { x: 1260, y: 40, z: 2310 };
const HW = 24, HD = 18, HIGH = 6.4;

type Spot = { kind: 'bj' | 'high' | 'roulette' | 'slots' | 'bar' | 'cage' | 'exit'; x: number; z: number; r: number; face?: number };

interface Place {
  spec: CasinoSpec;
  lot: Lot;
  door: { x: number; z: number };
}

// ------------------------------------------------------------------- painted textures
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}
const carpetTex = (base: string, motif: string) =>
  canvas(512, 512, (c) => {
    c.fillStyle = base;
    c.fillRect(0, 0, 512, 512);
    // (the wear and the pile: flecks of lighter and darker thread)
    for (let i = 0; i < 9000; i++) {
      c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '0,0,0'},${0.03 + Math.random() * 0.05})`;
      c.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    c.strokeStyle = motif;
    c.lineWidth = 6;
    for (const [x, y] of [[128, 128], [384, 384], [384, 128], [128, 384]]) {
      // a medallion: rings, petals, a diamond lattice between
      c.globalAlpha = 0.85;
      c.beginPath();
      c.arc(x, y, 70, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x, y, 46, 0, Math.PI * 2);
      c.stroke();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        c.beginPath();
        c.ellipse(x + Math.cos(a) * 58, y + Math.sin(a) * 58, 16, 7, a, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = '#e8c27a';
      c.globalAlpha = 0.7;
      c.beginPath();
      c.arc(x, y, 12, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 6;
    }
    c.globalAlpha = 0.45;
    c.lineWidth = 3;
    c.strokeStyle = '#1f6a63';
    for (let k = -512; k < 1024; k += 128) {
      c.beginPath();
      c.moveTo(k, 0);
      c.lineTo(k + 512, 512);
      c.moveTo(k + 512, 0);
      c.lineTo(k, 512);
      c.stroke();
    }
    c.globalAlpha = 1;
  }, [22, 16.5]);
const wallTex = (wall: string, trim: string) =>
  canvas(256, 512, (c) => {
    // walnut wainscot below, damask above, a gilt rail between
    const g = c.createLinearGradient(0, 300, 0, 512);
    g.addColorStop(0, '#3b2216');
    g.addColorStop(1, '#24140c');
    c.fillStyle = g;
    c.fillRect(0, 300, 256, 212);
    c.strokeStyle = 'rgba(0,0,0,.5)';
    c.lineWidth = 4;
    c.strokeRect(24, 330, 208, 150);
    c.strokeStyle = 'rgba(255,220,170,.12)';
    c.strokeRect(28, 334, 200, 142);
    c.fillStyle = wall;
    c.fillRect(0, 0, 256, 300);
    c.fillStyle = 'rgba(0,0,0,.22)';
    for (let y = 30; y < 300; y += 90)
      for (let x = 0; x < 256; x += 128) {
        const ox = (y / 90) % 2 ? 64 : 0;
        c.beginPath();
        c.ellipse(x + ox + 64, y, 26, 38, 0, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.ellipse(x + ox + 64, y, 10, 50, 0, 0, Math.PI * 2);
        c.fill();
      }
    c.fillStyle = trim;
    c.fillRect(0, 292, 256, 12);
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.fillRect(0, 302, 256, 3);
  }, [12, 1]);
const feltTex = (layout: 'bj' | 'roulette', high = false) =>
  canvas(1024, 512, (c) => {
    const g = c.createRadialGradient(512, 160, 40, 512, 260, 620);
    g.addColorStop(0, high ? '#7a1830' : '#178a52');
    g.addColorStop(1, high ? '#3c0a18' : '#0b4a2b');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 6000; i++) {
      c.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`;
      c.fillRect(Math.random() * 1024, Math.random() * 512, 2, 2);
    }
    c.strokeStyle = '#f2e6c4';
    c.fillStyle = '#f2e6c4';
    c.textAlign = 'center';
    if (layout === 'bj') {
      c.lineWidth = 4;
      c.font = '700 34px Georgia, serif';
      c.fillText('BLACKJACK PAYS 3 TO 2', 512, 210);
      c.font = '600 22px Georgia, serif';
      c.fillText('Dealer must stand on 17 and draw to 16', 512, 250);
      c.fillText(high ? 'HIGH LIMIT · $250,000 MAXIMUM' : 'Minimum $100 · Maximum $50,000', 512, 285);
      for (let k = 0; k < 5; k++) {
        const a = Math.PI * (0.18 + (k / 4) * 0.64), x = 512 - Math.cos(a) * 380, y = 40 + Math.sin(a) * 400;
        c.beginPath();
        c.arc(x, y, 34, 0, Math.PI * 2);
        c.stroke();
        c.strokeRect(x - 28, y - 100, 56, 40);
      }
      c.lineWidth = 3;
      c.beginPath();
      c.arc(512, 40, 300, Math.PI * 0.12, Math.PI * 0.88);
      c.stroke();
    } else {
      // the betting layout: 0, then three rows of twelve, red and black
      const reds = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
      const x0 = 140, y0 = 110, w = 62, h = 70;
      c.lineWidth = 3;
      c.strokeRect(x0 - 70, y0, 70, h * 3);
      c.font = '700 30px Georgia, serif';
      c.fillText('0', x0 - 35, y0 + h * 1.5 + 10);
      for (let n = 1; n <= 36; n++) {
        const col = Math.floor((n - 1) / 3), row = 2 - ((n - 1) % 3), x = x0 + col * w, y = y0 + row * h;
        c.strokeRect(x, y, w, h);
        c.fillStyle = reds.has(n) ? '#c8213b' : '#151515';
        c.beginPath();
        c.ellipse(x + w / 2, y + h / 2, 22, 26, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#f2e6c4';
        c.font = '700 22px Georgia, serif';
        c.fillText(String(n), x + w / 2, y + h / 2 + 8);
      }
      c.font = '700 24px Georgia, serif';
      ['1st 12', '2nd 12', '3rd 12'].forEach((t, i) => (c.strokeRect(x0 + i * w * 4, y0 + h * 3, w * 4, 56), c.fillText(t, x0 + i * w * 4 + w * 2, y0 + h * 3 + 37)));
      ['1 to 18', 'EVEN', 'RED', 'BLACK', 'ODD', '19 to 36'].forEach((t, i) => (c.strokeRect(x0 + i * w * 2, y0 + h * 3 + 56, w * 2, 56), c.fillText(t, x0 + i * w * 2 + w, y0 + h * 3 + 93)));
    }
  });
const neonTex = (text: string, color: string, glow: string, w = 1024, h = 256, font = 'Barlow') =>
  canvas(w, h, (c) => {
    c.clearRect(0, 0, w, h);
    let px = Math.round(h * 0.62);
    do c.font = `800 ${px}px "${font}", sans-serif`;
    while (c.measureText(text).width > w * 0.9 && --px > 20);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (const [blur, a] of [[40, 0.9], [18, 1], [6, 1]] as const) {
      c.shadowColor = color;
      c.shadowBlur = blur;
      c.globalAlpha = a;
      c.fillStyle = color;
      c.fillText(text, w / 2, h / 2);
    }
    c.shadowBlur = 0;
    c.globalAlpha = 1;
    c.fillStyle = glow;
    c.fillText(text, w / 2, h / 2);
  });
const screenTex = (seed: number) =>
  canvas(256, 256, (c) => {
    const r = rng(seed);
    const bg = c.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, `hsl(${Math.floor(r() * 360)},70%,22%)`);
    bg.addColorStop(1, '#05050a');
    c.fillStyle = bg;
    c.fillRect(0, 0, 256, 256);
    c.textAlign = 'center';
    c.font = '800 30px Barlow, sans-serif';
    c.fillStyle = '#ffd76a';
    c.fillText(['PELICAN GOLD', 'LUCKY 7s', 'REEF RICHES', 'NEON NIGHTS', 'TREASURE COVE', 'HOT FLAMINGO'][Math.floor(r() * 6)], 128, 46);
    const sym = ['7', 'BAR', '♦', '★', '🌴'.length ? 'PALM' : 'PALM', 'SHELL'];
    for (let k = 0; k < 3; k++) {
      c.fillStyle = '#f7f3ea';
      c.fillRect(20 + k * 76, 70, 66, 110);
      c.fillStyle = ['#c8213b', '#1d1d1f', '#1f6e8a', '#c9971c'][Math.floor(r() * 4)];
      c.font = '800 28px Barlow, sans-serif';
      c.fillText(sym[Math.floor(r() * sym.length)], 53 + k * 76, 136);
    }
    c.fillStyle = '#ff4f8b';
    c.fillRect(14, 124, 228, 3);
    c.fillStyle = '#7ee2a8';
    c.font = '700 22px Barlow, sans-serif';
    c.fillText(`JACKPOT $${Math.floor(20 + r() * 900)},${String(Math.floor(r() * 999)).padStart(3, '0')}`, 128, 222);
  });
const barTex = () =>
  canvas(1024, 256, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#2b1a10');
    g.addColorStop(1, '#120a06');
    c.fillStyle = g;
    c.fillRect(0, 0, 1024, 256);
    // backlit shelves of bottles
    for (const y of [20, 140]) {
      const l = c.createLinearGradient(0, y, 0, y + 110);
      l.addColorStop(0, 'rgba(255,200,120,.55)');
      l.addColorStop(1, 'rgba(255,170,80,.08)');
      c.fillStyle = l;
      c.fillRect(0, y, 1024, 110);
      c.fillStyle = '#c9a15a';
      c.fillRect(0, y + 108, 1024, 6);
      for (let x = 10; x < 1010; x += 18 + Math.random() * 10) {
        const h = 50 + Math.random() * 46, w = 10 + Math.random() * 8;
        c.fillStyle = ['rgba(40,120,60,.9)', 'rgba(150,80,20,.9)', 'rgba(220,220,230,.75)', 'rgba(110,30,30,.9)', 'rgba(60,40,20,.95)', 'rgba(30,60,140,.85)'][Math.floor(Math.random() * 6)];
        c.fillRect(x, y + 108 - h, w, h);
        c.fillRect(x + w / 2 - 2, y + 108 - h - 16, 4, 18);
        c.fillStyle = 'rgba(255,255,255,.35)';
        c.fillRect(x + 2, y + 112 - h, 2, h - 10);
        c.fillStyle = 'rgba(245,235,210,.8)';
        c.fillRect(x + 1, y + 108 - h * 0.55, w - 2, h * 0.22);
      }
    }
  });

/** a mesh made once and then stood about the room many times */
function many(geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Matrix4[], colors?: THREE.Color[]) {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, at.length));
  at.forEach((q, i) => m.setMatrixAt(i, q));
  if (colors) colors.forEach((c, i) => m.setColorAt(i, c));
  m.count = at.length;
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
}
const T = (x: number, y: number, z: number, ry = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s));

export class Casinos {
  readonly places: Place[] = [];
  /** the casino you are in */
  inside: CasinoSpec | null = null;
  private room: THREE.Group | null = null;
  private walls: Box[] = [];
  private spots: Spot[] = [];
  private folk: { h: Human; sit: boolean; y: number }[] = [];
  private wheels: THREE.Object3D[] = [];
  private chase: THREE.InstancedMesh[] = [];
  private busy = 0;
  private t = 0;
  /** at a table: the phone shows that game, with the room's limits */
  playing: Spot['kind'] | null = null;

  constructor(private g: Game) {
    for (const spec of CASINOS) {
      const lot = g.lot(spec.lot, { x: spec.near[0], z: spec.near[1] });
      const place = { spec, lot, door: g.front(lot, 2.2) };
      this.places.push(place);
      this.outside(place);
    }
  }

  // ------------------------------------------------------------------- outside: sign, canopy, carpet, lights
  private outside(p: Place) {
    const g = this.g, th = p.spec.theme, rot = p.lot.rot, fx = Math.sin(rot), fz = Math.cos(rot);
    const grp = new THREE.Group();
    const face = g.front(p.lot, 0);
    grp.position.set(face.x, g.kerbY(p.door.x, p.door.z), face.z);
    grp.rotation.y = rot;
    // the sign, high on the front
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(16, 4), new THREE.MeshBasicMaterial({ map: neonTex(p.spec.short.toUpperCase(), th.neon, th.glow), transparent: true, toneMapped: false, depthWrite: false }));
    sign.position.set(0, 9.5, 0.4);
    grp.add(sign);
    const sub = new THREE.Mesh(new THREE.PlaneGeometry(8, 1.2), new THREE.MeshBasicMaterial({ map: neonTex('CASINO · OPEN 24 HOURS', '#ffd76a', '#fff4c8', 1024, 160), transparent: true, toneMapped: false, depthWrite: false }));
    sub.position.set(0, 7.2, 0.4);
    grp.add(sub);
    // the canopy out over the pavement, on two gilt columns, its edge full of bulbs
    const gold = new THREE.MeshStandardMaterial({ color: th.trim, metalness: 0.85, roughness: 0.3 });
    const dark = new THREE.MeshStandardMaterial({ color: '#16121a', metalness: 0.3, roughness: 0.5 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(12, 0.5, 5), dark);
    canopy.position.set(0, 4.4, 2.5);
    canopy.castShadow = true;
    grp.add(canopy);
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.7, 0.2), gold);
    fascia.position.set(0, 4.45, 5.05);
    grp.add(fascia);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 4.6), new THREE.MeshBasicMaterial({ color: '#ffe2a8', toneMapped: false }));
    under.rotation.x = Math.PI / 2;
    under.position.set(0, 4.14, 2.5);
    grp.add(under);
    for (const sx of [-5.4, 5.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 4.2, 16), gold);
      col.position.set(sx, 2.1, 4.7);
      col.castShadow = true;
      grp.add(col);
    }
    // bulbs round the canopy's edge, chasing (two sets, lit in turn)
    const bulbs: THREE.Matrix4[][] = [[], []];
    let k = 0;
    for (let x = -5.8; x <= 5.8; x += 0.4) bulbs[k++ % 2].push(T(x, 4.12, 5.12));
    for (let z = 0.4; z <= 5; z += 0.4) for (const x of [-6.05, 6.05]) bulbs[k++ % 2].push(T(x, 4.12, z));
    const bg = new THREE.SphereGeometry(0.07, 8, 6);
    for (let i = 0; i < 2; i++) {
      const m = many(bg, new THREE.MeshBasicMaterial({ color: '#fff1b0', toneMapped: false }), bulbs[i]);
      grp.add(m);
      this.chase.push(m);
    }
    // a red carpet from the door to the kerb, with brass stanchions and ropes
    const carpet = new THREE.Mesh(new THREE.PlaneGeometry(3, 6.4), new THREE.MeshStandardMaterial({ color: '#8a1020', roughness: 0.95 }));
    carpet.rotation.x = -Math.PI / 2;
    carpet.position.set(0, 0.03, 3.4);
    carpet.receiveShadow = true;
    grp.add(carpet);
    const post = new THREE.CylinderGeometry(0.05, 0.07, 1, 10), rope = new THREE.MeshStandardMaterial({ color: '#7a0d1a', roughness: 0.7 });
    for (const sx of [-1.8, 1.8]) {
      for (let z = 1.2; z <= 6; z += 1.6) {
        const s = new THREE.Mesh(post, gold);
        s.position.set(sx, 0.5, z);
        grp.add(s);
      }
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4.8, 6), rope);
      r.rotation.x = Math.PI / 2;
      r.position.set(sx, 0.86, 3.6);
      grp.add(r);
    }
    // the doors: bright glass in a gilt frame
    const doors = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3), new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }));
    doors.position.set(0, 1.5, 0.12);
    grp.add(doors);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.3, 0.12), gold);
    frame.position.set(0, 1.62, 0.05);
    grp.add(frame);
    for (const x of [-1.05, 0, 1.05]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3, 0.05), gold);
      bar.position.set(x, 1.5, 0.16);
      grp.add(bar);
    }
    g.d.scene.add(grp);
    void fx;
    void fz;
  }

  // ------------------------------------------------------------------- inside
  private build(spec: CasinoSpec) {
    const g = this.g, th = spec.theme, room = new THREE.Group();
    room.position.set(AT.x, AT.y, AT.z);
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
    const add = (m: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) => {
      m.position.set(x, y, z);
      m.rotation.y = ry;
      room.add(m);
      return m;
    };
    const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.receiveShadow = true;
      return add(m, x, y, z, ry);
    };
    const glow = (c: string) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    const gold = std({ color: th.trim, metalness: 0.9, roughness: 0.28, emissive: th.trim, emissiveIntensity: 0.12 });
    const black = std({ color: '#141216', roughness: 0.45, metalness: 0.2, emissive: '#0a0a0c', emissiveIntensity: 0.4 });
    const leather = std({ color: '#2a0f0c', roughness: 0.55, emissive: '#120604', emissiveIntensity: 0.5 });
    const wood = std({ color: '#4a2a18', roughness: 0.45, emissive: '#1a0c06', emissiveIntensity: 0.5 });
    // (this room is lit by its own fittings: every surface carries a little of that light, so it reads at any hour)
    const lit = (o: THREE.MeshStandardMaterialParameters, k = 0.55): THREE.Material =>
      // (the Chromebook renderer has no glow maps: the same picture, flat, at the brightness it would have)
      LITE ? new THREE.MeshBasicMaterial({ map: o.map ?? null, color: new THREE.Color(0.55 + k * 0.6, 0.55 + k * 0.6, 0.55 + k * 0.6) }) : std({ ...o, emissive: '#ffffff', emissiveMap: o.map, emissiveIntensity: k });

    // ---- the shell: carpet, panelled walls, coffered ceiling
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, HD * 2), lit({ map: carpetTex(th.carpet, th.motif), roughness: 0.95 }, 0.45));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    add(floor);
    const wt = wallTex(th.wall, th.trim);
    for (const [w, x, z, ry] of [[HW * 2, 0, -HD, 0], [HW * 2, 0, HD, Math.PI], [HD * 2, -HW, 0, Math.PI / 2], [HD * 2, HW, 0, -Math.PI / 2]] as const) {
      const t = wt.clone();
      t.needsUpdate = true;
      t.repeat.set(w / 4, 1);
      add(new THREE.Mesh(new THREE.PlaneGeometry(w, HIGH), lit({ map: t, roughness: 0.7 }, 0.5)), x, HIGH / 2, z, ry);
    }
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(HW * 2, HD * 2), std({ color: '#1a1214', roughness: 0.8, emissive: '#120c0c', emissiveIntensity: 1 }));
    ceil.rotation.x = Math.PI / 2;
    add(ceil, 0, HIGH, 0);
    // coffers: a gilt grid of beams with a warm cove light in each
    const beams: THREE.Matrix4[] = [];
    for (let x = -HW + 4; x < HW; x += 4) beams.push(new THREE.Matrix4().compose(new THREE.Vector3(x, HIGH - 0.18, 0), new THREE.Quaternion(), new THREE.Vector3(0.25, 0.36, HD * 2)));
    for (let z = -HD + 4; z < HD; z += 4) beams.push(new THREE.Matrix4().compose(new THREE.Vector3(0, HIGH - 0.18, z), new THREE.Quaternion(), new THREE.Vector3(HW * 2, 0.36, 0.25)));
    room.add(many(new THREE.BoxGeometry(1, 1, 1), gold, beams));
    const downs: THREE.Matrix4[] = [];
    for (let x = -HW + 2; x < HW; x += 4) for (let z = -HD + 2; z < HD; z += 4) downs.push(T(x, HIGH - 0.02, z));
    room.add(many(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 14), glow('#ffe7b8'), downs));
    // pools of light on the carpet under them (soft discs, added on)
    const pool = canvas(128, 128, (c) => {
      const r = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      r.addColorStop(0, 'rgba(255,214,150,.2)');
      r.addColorStop(0.5, 'rgba(255,214,150,.08)');
      r.addColorStop(1, 'rgba(255,214,150,0)');
      c.fillStyle = r;
      c.fillRect(0, 0, 128, 128);
    });
    const pools = downs.map((q) => {
      const p = new THREE.Vector3().setFromMatrixPosition(q);
      return new THREE.Matrix4().compose(new THREE.Vector3(p.x, 0.02, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), new THREE.Vector3(4.6, 4.6, 1));
    });
    room.add(many(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), pools));
    // columns, mirrored, with gilt capitals and bases
    const colGeo = new THREE.CylinderGeometry(0.55, 0.55, HIGH, 24), cap = new THREE.CylinderGeometry(0.85, 0.6, 0.5, 24), mirror = std({ color: '#c9c3c8', metalness: 1, roughness: 0.06, emissive: '#2a2428', emissiveIntensity: 1 });
    const cols: THREE.Matrix4[] = [], caps: THREE.Matrix4[] = [], bases: THREE.Matrix4[] = [];
    for (const x of [-12, 0, 12]) for (const z of [-6, 6]) {
      cols.push(T(x, HIGH / 2, z));
      caps.push(T(x, HIGH - 0.6, z));
      bases.push(new THREE.Matrix4().compose(new THREE.Vector3(x, 0.25, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, 0, 0)), new THREE.Vector3(1, 1, 1)));
    }
    room.add(many(colGeo, mirror, cols), many(cap, gold, caps), many(cap, gold, bases));
    this.walls = [];
    const wall = (x: number, z: number, hx: number, hz: number, h = HIGH, kind: Box['kind'] = 'building') => {
      const b = g.d.city.collide.add(AT.x + x, AT.z + z, hx, hz, 0, h, kind, AT.y);
      this.walls.push(b);
    };
    wall(0, -HD - 0.5, HW + 1, 0.5);
    wall(0, HD + 0.5, HW + 1, 0.5);
    wall(-HW - 0.5, 0, 0.5, HD + 1);
    wall(HW + 0.5, 0, 0.5, HD + 1);
    for (const x of [-12, 0, 12]) for (const z of [-6, 6]) wall(x, z, 0.55, 0.55, HIGH, 'prop');

    // ---- three chandeliers: a gilt ring of crystal drops round a bright heart
    const drop = new THREE.OctahedronGeometry(0.09), crystal = new THREE.MeshBasicMaterial({ color: '#fff6e0', toneMapped: false });
    for (const x of [-12, 0, 12]) {
      const at: THREE.Matrix4[] = [];
      for (let ring = 0; ring < 3; ring++) {
        const rr = 1.6 - ring * 0.45, n = 28 - ring * 7;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2;
          for (let j = 0; j < 3; j++) at.push(T(x + Math.cos(a) * rr, HIGH - 1.2 - ring * 0.35 - j * 0.16, Math.sin(a) * rr));
        }
      }
      room.add(many(drop, crystal, at));
      const heart = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14), new THREE.MeshBasicMaterial({ color: '#ffe0a0', toneMapped: false }));
      add(heart, x, HIGH - 1.6, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.05, 8, 48), gold);
      ring.rotation.x = Math.PI / 2;
      add(ring, x, HIGH - 1.15, 0);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8), gold);
      add(rod, x, HIGH - 0.55, 0);
    }

    // ---- slot banks along the west side: back-to-back rows, glowing screens and toppers, a stool at each
    const screens = [0, 1, 2, 3].map((i) => new THREE.MeshBasicMaterial({ map: screenTex(i * 7 + spec.id.length), toneMapped: false }));
    const body: THREE.Matrix4[] = [], tops: THREE.Matrix4[] = [], topC: THREE.Color[] = [], stools: THREE.Matrix4[] = [], seats: THREE.Matrix4[] = [];
    const scr: THREE.Matrix4[][] = [[], [], [], []];
    let n = 0;
    for (const z of [-14, -9, -2, 3, 10]) for (const side of [-1, 1]) for (let i = 0; i < 7; i++) {
      const x = -21 + i * 1.05, zz = z + side * 0.45, ry = side > 0 ? 0 : Math.PI;
      body.push(T(x, 0.9, zz, ry));
      tops.push(T(x, 2.0, zz, ry));
      topC.push(new THREE.Color().setHSL(((n * 0.137) % 1), 0.85, 0.55));
      scr[n % 4].push(new THREE.Matrix4().compose(new THREE.Vector3(x, 1.25, zz + side * 0.36), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.18 * side, ry, 0)), new THREE.Vector3(1, 1, 1)));
      stools.push(T(x, 0.35, zz + side * 1.0));
      seats.push(T(x, 0.72, zz + side * 1.0));
      this.spots.push({ kind: 'slots', x, z: zz + side * 1.0, r: 0.75, face: ry });
      n++;
    }
    room.add(many(new THREE.BoxGeometry(0.85, 1.8, 0.7), black, body));
    const topper = many(new THREE.BoxGeometry(0.85, 0.4, 0.68), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), tops, topC);
    room.add(topper);
    scr.forEach((s, i) => room.add(many(new THREE.PlaneGeometry(0.66, 0.66), screens[i], s)));
    room.add(many(new THREE.CylinderGeometry(0.06, 0.18, 0.7, 10), gold, stools), many(new THREE.CylinderGeometry(0.24, 0.22, 0.12, 16), leather, seats));
    for (const z of [-14, -9, -2, 3, 10]) wall(-17.85, z, 3.7, 0.4, 2.2, 'prop');
    const slotsSign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: neonTex('SLOTS', th.neon, th.glow, 512, 128), transparent: true, toneMapped: false, depthWrite: false }));
    add(slotsSign, -HW + 0.06, 4.6, -3, Math.PI / 2);

    // ---- blackjack: four half-moon tables, the last behind a rope for the high rollers
    const bj = (x: number, z: number, high: boolean) => {
      const t = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 0.08, 40, 1, false, -Math.PI / 2, Math.PI), lit({ map: feltTex('bj', high), roughness: 0.95 }, 0.45));
      top.position.y = 0.88;
      top.receiveShadow = true;
      t.add(top);
      const rail = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.1, 10, 40, Math.PI), leather);
      rail.rotation.set(Math.PI / 2, 0, Math.PI);
      rail.position.y = 0.93;
      t.add(rail);
      const edge = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.12), wood);
      edge.position.set(0, 0.88, 0);
      t.add(edge);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 0.82, 32, 1, false, -Math.PI / 2, Math.PI), wood);
      base.position.y = 0.42;
      t.add(base);
      // the dealer's rack of chips, the shoe
      const chipC = ['#f4f1ea', '#c8213b', '#1f6ec8', '#1f8a54', '#141414', '#7a3fc8'];
      chipC.forEach((c, i) => {
        const s = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.12 + (i % 3) * 0.04, 12), std({ color: c, roughness: 0.4, emissive: c, emissiveIntensity: 0.15 }));
        s.position.set(-0.45 + i * 0.16, 0.98, 0.18);
        t.add(s);
      });
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.4), black);
      shoe.position.set(0.95, 0.98, 0.25);
      t.add(shoe);
      for (let k = 0; k < 5; k++) {
        const a = Math.PI * (0.15 + (k / 4) * 0.7), sx = -Math.cos(a) * 2.2, sz = Math.sin(a) * 2.2;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.2, 0.7, 10), gold);
        st.position.set(sx, 0.35, sz);
        const sea = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.14, 16), leather);
        sea.position.set(sx, 0.74, sz);
        t.add(st, sea);
      }
      add(t, x, 0, z, 0);
      wall(x, z + 0.8, 1.8, 0.9, 1.0, 'prop');
      this.spots.push({ kind: high ? 'high' : 'bj', x, z: z + 2.4, r: 1.9 });
      if (high) {
        const s = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.2), new THREE.MeshBasicMaterial({ map: neonTex('HIGH LIMIT', '#ffd76a', '#fff4c8', 512, 128), transparent: true, toneMapped: false, depthWrite: false }));
        add(s, x, 4.3, -HD + 0.06);
      }
      return { x, z };
    };
    const tables = [bj(-5, -11, false), bj(3, -11, false), bj(-5, -1.5, false), bj(14, -12, true)];
    const bjSign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.6), new THREE.MeshBasicMaterial({ map: neonTex('BLACKJACK', th.neon, th.glow, 512, 128), transparent: true, toneMapped: false, depthWrite: false }));
    add(bjSign, -1, 4.6, -HD + 0.06);
    // a rope round the high-limit table
    const ropeM = std({ color: '#7a0d1a', roughness: 0.7 });
    for (const [x0, z0, x1, z1] of [[10.5, -8.5, 17.5, -8.5], [10.5, -8.5, 10.5, -15]] as const) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, len, 6), ropeM);
      r.rotation.set(Math.PI / 2, 0, 0);
      add(r, (x0 + x1) / 2, 0.86, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0));
      for (let k = 0; k <= Math.round(len / 1.6); k++) {
        const t = k / Math.round(len / 1.6);
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1, 10), gold);
        add(p, x0 + (x1 - x0) * t, 0.5, z0 + (z1 - z0) * t);
      }
    }

    // ---- roulette: two long tables with their wheels turning
    this.wheels = [];
    for (const [x, z] of [[6, 3], [6, 9.5]] as const) {
      const top = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 1.8), lit({ map: feltTex('roulette'), roughness: 0.95 }, 0.45));
      add(top, x, 0.9, z);
      box(4.6, 0.16, 2.0, wood, x, 0.84, z);
      box(4.2, 0.8, 1.5, wood, x, 0.42, z);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.6, 0.22, 40), wood);
      add(bowl, x - 2.9, 0.98, z);
      const wheel = new THREE.Group();
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 37), lit({ map: canvas(256, 256, (c) => {
        for (let i = 0; i < 37; i++) {
          c.fillStyle = i === 0 ? '#1f8a54' : i % 2 ? '#c8213b' : '#141414';
          c.beginPath();
          c.moveTo(128, 128);
          c.arc(128, 128, 128, (i / 37) * Math.PI * 2, ((i + 1) / 37) * Math.PI * 2);
          c.fill();
        }
        c.fillStyle = '#6a4424';
        c.beginPath();
        c.arc(128, 128, 70, 0, Math.PI * 2);
        c.fill();
      }), roughness: 0.4 }, 0.5));
      disc.position.y = 0.06;
      const hub = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 16), gold);
      hub.position.y = 0.18;
      wheel.add(disc, hub);
      add(wheel, x - 2.9, 1.04, z);
      this.wheels.push(wheel);
      for (let k = 0; k < 4; k++) {
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.2, 0.7, 10), gold);
        add(st, x - 1.2 + k * 1.1, 0.35, z + 1.6);
        const sea = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.14, 16), leather);
        add(sea, x - 1.2 + k * 1.1, 0.74, z + 1.6);
      }
      wall(x - 0.4, z, 2.8, 1.0, 1.0, 'prop');
      this.spots.push({ kind: 'roulette', x, z: z + 1.9, r: 2.2 });
      tables.push({ x: x - 3.6, z: z - 0.6 });
    }
    const rSign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: neonTex('ROULETTE', th.neon, th.glow, 512, 128), transparent: true, toneMapped: false, depthWrite: false }));
    add(rSign, HW - 0.06, 4.6, 6, -Math.PI / 2);

    // ---- the bar, along the east wall: marble top, padded front, bottles lit from behind, stools
    const barX = HW - 3.2;
    box(1.2, 1.05, 12, std({ color: '#2c1810', roughness: 0.5, emissive: '#1a0c06', emissiveIntensity: 0.6 }), barX, 0.53, -8);
    box(1.4, 0.08, 12.2, std({ color: '#e9e2d6', roughness: 0.15, metalness: 0.05, emissive: '#3a362f', emissiveIntensity: 0.6 }), barX, 1.09, -8);
    box(0.06, 0.12, 12, gold, barX - 0.72, 0.95, -8);
    const back = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ map: barTex(), toneMapped: false }));
    add(back, HW - 0.06, 2.2, -8, -Math.PI / 2);
    for (let k = 0; k < 8; k++) {
      const z = -13.2 + k * 1.45;
      const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.2, 0.8, 10), gold);
      add(st, barX - 1.3, 0.4, z);
      const sea = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.23, 0.14, 16), leather);
      add(sea, barX - 1.3, 0.84, z);
    }
    wall(barX, -8, 0.7, 6.1, 1.2, 'prop');
    this.spots.push({ kind: 'bar', x: barX - 1.6, z: -8, r: 6 });
    const barSign = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.2), new THREE.MeshBasicMaterial({ map: neonTex('THE BAR', '#ffd76a', '#fff4c8', 512, 128), transparent: true, toneMapped: false, depthWrite: false }));
    add(barSign, HW - 0.06, 4.6, -8, -Math.PI / 2);

    // ---- the cage: the cashier behind brass bars, by the door
    box(6, 1.15, 0.8, wood, 14, 0.58, 15.6);
    box(6.2, 0.06, 0.9, gold, 14, 1.18, 15.6);
    const bars: THREE.Matrix4[] = [];
    for (let x = 11.2; x <= 16.8; x += 0.18) bars.push(T(x, 2.1, 15.6));
    room.add(many(new THREE.CylinderGeometry(0.015, 0.015, 1.8, 6), gold, bars));
    box(6.2, 0.2, 0.9, gold, 14, 3.05, 15.6);
    const cageSign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: neonTex('CASHIER', '#ffd76a', '#fff4c8', 512, 128), transparent: true, toneMapped: false, depthWrite: false }));
    add(cageSign, 14, 3.7, 15.5, Math.PI);
    wall(14, 15.6, 3.1, 0.5, 3.2, 'prop');
    this.spots.push({ kind: 'cage', x: 14, z: 14.2, r: 2.2 });

    // ---- the door you came in by, and the big sign over the floor
    const exitGlow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 3), new THREE.MeshBasicMaterial({ color: '#fff2d6', toneMapped: false }));
    box(4.7, 3.4, 0.04, gold, 0, 1.65, HD - 0.02);
    add(exitGlow, 0, 1.5, HD - 0.06, Math.PI);
    for (const x of [-1.05, 0, 1.05]) box(0.08, 3, 0.04, gold, x, 1.5, HD - 0.09);
    box(4.2, 0.08, 0.04, gold, 0, 1.0, HD - 0.09);
    const exitSign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.5), new THREE.MeshBasicMaterial({ map: neonTex('EXIT', '#ff4040', '#ffd0d0', 256, 80), transparent: true, toneMapped: false, depthWrite: false }));
    add(exitSign, 0, 3.6, HD - 0.08, Math.PI);
    this.spots.push({ kind: 'exit', x: 0, z: HD - 1.2, r: 1.8 });
    const big = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.2), new THREE.MeshBasicMaterial({ map: neonTex(spec.short.toUpperCase(), th.neon, th.glow), transparent: true, toneMapped: false, depthWrite: false }));
    add(big, -4, 4.4, HD - 0.08, Math.PI);
    // potted palms by the door
    for (const x of [-3.6, 3.6]) {
      box(0.7, 0.8, 0.7, gold, x, 0.4, HD - 1.2);
      // a clipped bay tree in a brass urn: three leafy balls up a trunk
      const leafy = std({ color: '#24501f', roughness: 0.9, emissive: '#0c2209', emissiveIntensity: 0.7, flatShading: true });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.6, 8), wood);
      add(trunk, x, 1.6, HD - 1.2);
      for (const [y, rr] of [[1.45, 0.42], [2.05, 0.36], [2.55, 0.26]]) add(new THREE.Mesh(new THREE.IcosahedronGeometry(rr, 1), leafy), x, y, HD - 1.2);
    }

    // ---- the people: a dealer at every table, players on some stools, a bartender and a cashier
    const r = rng(spec.id.length * 99 + 7);
    const person = (x: number, z: number, heading: number, sit: boolean, look = randomLook(r)) => {
      const h = new Human(g.d.people, look, LITE);
      h.pos.set(AT.x + x, AT.y, AT.z + z);
      h.heading = heading;
      h.root.position.set(AT.x + x, AT.y + (sit ? 0.32 : 0), AT.z + z);
      h.root.rotation.set(0, heading, 0);
      g.d.scene.add(h.root);
      this.folk.push({ h, sit, y: sit ? 0.32 : 0 });
    };
    const uniform = (female: boolean) => ({ ...randomLook(r, female), top: 'tshirt' as const, topColor: 0xf4f1ea, tint: 0.2, bottom: 'none' as const, bottomColor: 0x111111 });
    for (const t of tables.slice(0, 4)) person(t.x, t.z - 0.75, 0, false, uniform(r() < 0.4));
    for (const t of tables.slice(4)) person(t.x, t.z, Math.PI / 2, false, uniform(r() < 0.5));
    person(HW - 1.6, -8, -Math.PI / 2, false, uniform(true));
    person(14, 16.4, Math.PI, false, uniform(false));
    const crowd = LITE ? 4 : 9;
    for (let k = 0; k < crowd; k++) {
      const pick = r();
      if (pick < 0.5) {
        const sp = this.spots.filter((s) => s.kind === 'slots')[Math.floor(r() * 70)];
        if (sp) person(sp.x, sp.z, (sp.face ?? 0) + Math.PI, true);
      } else if (pick < 0.8) {
        const t = tables[Math.floor(r() * 3)], a = Math.PI * (0.15 + Math.floor(r() * 5) * 0.175);
        person(t.x - Math.cos(a) * 2.2, t.z + Math.sin(a) * 2.2, Math.atan2(Math.cos(a), -Math.sin(a)), true);
      } else person(barX - 1.3, -13.2 + Math.floor(r() * 8) * 1.45, Math.PI / 2, true);
    }
    for (const w of this.walls) w.alive = true;
    g.d.scene.add(room);
    this.room = room;
  }

  private tear() {
    const g = this.g;
    if (this.room) {
      g.d.scene.remove(this.room);
      this.room.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
        for (const q of mats) {
          (q as THREE.MeshBasicMaterial).map?.dispose();
          q.dispose();
        }
      });
    }
    this.room = null;
    for (const f of this.folk) {
      g.d.scene.remove(f.h.root);
      f.h.dispose();
    }
    this.folk = [];
    for (const w of this.walls) w.alive = false;
    this.walls = [];
    this.spots = [];
  }

  // ------------------------------------------------------------------- in and out
  floor(x: number, z: number): number | null {
    return this.inside && Math.abs(x - AT.x) < HW + 1 && Math.abs(z - AT.z) < HD + 1 ? AT.y : null;
  }
  get roof() {
    return this.inside ? AT.y + HIGH - 0.4 : Infinity;
  }
  enter(p: Place) {
    const g = this.g;
    g.homes.blink(() => {
      this.inside = p.spec;
      this.build(p.spec);
      g.me.pos.set(AT.x, AT.y, AT.z + HD - 2.5);
      g.me.vel.set(0, 0);
      g.me.heading = Math.PI;
      g.camYaw = 0;
      g.camPitch = -0.1;
      if (LITE) {
        L.uRoomAt.value.set(AT.x, AT.y + HIGH / 2, AT.z);
        L.uRoomR.value.set(HW, HIGH / 2, HD);
      }
      g.hud.area(p.spec.name, 'Sapphire Strip');
      if (g.wallet.tip('casino')) g.hud.toast('Walk up to a <b>table</b>, a <b>slot machine</b>, the <b>bar</b> or the <b>cashier</b> and press <kbd>E</kbd>.', 8);
    });
  }
  leave(quick = false) {
    const s = this.inside;
    if (!s) return;
    const g = this.g;
    const go = () => {
      this.stopPlaying();
      this.inside = null;
      this.tear();
      if (LITE) L.uRoomAt.value.y = -1e4;
      if (quick) return;
      const p = this.places.find((q) => q.spec === s)!;
      g.me.pos.set(p.door.x, g.kerbY(p.door.x, p.door.z), p.door.z);
      g.me.vel.set(0, 0);
      g.me.heading = p.lot.rot;
      g.camYaw = p.lot.rot + Math.PI;
    };
    if (quick) go();
    else g.homes.blink(go);
  }
  stopPlaying() {
    if (!this.playing) return;
    this.playing = null;
    this.g.phone.table(null);
  }

  /** what E does: the door outside, or whatever you're standing at inside */
  foot(): string | null {
    const g = this.g, e = g.input.hit('KeyE') && this.busy <= 0, P = g.me.pos;
    if (!this.inside) {
      for (const p of this.places) {
        if (Math.hypot(P.x - p.door.x, P.z - p.door.z) > 2.4) continue;
        if (g.missions.active) return null;
        if (g.police.level > 0) return 'The doormen won’t let you in with the police outside';
        if (g.banks.bag > 0) return 'Not with a bag of the bank’s money';
        if (e) (this.busy = 1.5), this.enter(p);
        return `<kbd>E</kbd>Go in · ${p.spec.name}`;
      }
      return null;
    }
    const lx = P.x - AT.x, lz = P.z - AT.z;
    let best: Spot | null = null, bd = Infinity;
    for (const s of this.spots) {
      const d = Math.hypot(lx - s.x, lz - s.z);
      if (d < s.r && d < bd) (bd = d), (best = s);
    }
    if (!best) {
      if (this.playing) this.stopPlaying();
      return null;
    }
    const s = best, name = this.inside.short;
    if (this.playing && this.playing !== s.kind) this.stopPlaying();
    if (this.playing) return null;
    const act = (t: string) => `<kbd>E</kbd>${t}`;
    switch (s.kind) {
      case 'exit':
        if (e) (this.busy = 1), this.leave();
        return act('Go out to the Strip');
      case 'bj':
      case 'high':
      case 'roulette':
      case 'slots':
        if (e) {
          this.busy = 0.5;
          this.playing = s.kind;
          g.phone.table(s.kind === 'high' ? 'bj' : s.kind, s.kind === 'high' ? 250000 : s.kind === 'slots' ? 10000 : 50000, s.kind === 'high' ? 'High limit' : name);
        }
        return act(s.kind === 'bj' ? 'Sit down at blackjack · up to $50k a hand' : s.kind === 'high' ? 'High-limit blackjack · up to $250k a hand' : s.kind === 'roulette' ? 'Play roulette · up to $50k' : 'Play this slot machine');
      case 'bar':
        if (e) {
          this.busy = 1;
          if (g.money < 25) g.hud.toast('A drink is $25.', 3);
          else {
            g.money -= 25;
            g.health = Math.min(100, g.health + 15);
            g.hud.toast(['A mojito, heavy on the mint.', 'Rum and coke, no ice.', 'A Cuba libre, on a napkin with the casino’s name.', 'Something blue with an umbrella in it.'][Math.floor(Math.random() * 4)] + ' <b>-$25</b>', 3);
            g.audio.burst('cash', 0.5);
          }
        }
        return act('Buy a drink · $25');
      case 'cage': {
        const net = g.wallet.stats.casino;
        if (e) {
          this.busy = 1;
          g.hud.toast(`The cashier checks the book: all told you’re <b>${net >= 0 ? 'up' : 'down'} ${cash(Math.abs(net))}</b> across the casinos and the app.`, 5);
        }
        return act('Talk to the cashier');
      }
    }
    return null;
  }

  update(dt: number) {
    this.busy -= dt;
    this.t += dt;
    const on = Math.floor(this.t / 0.35) % 2;
    this.chase.forEach((m, i) => (m.visible = (i % 2) === on || this.g.d.sky.night < 0.3));
    if (!this.inside) return;
    for (const w of this.wheels) w.rotation.y += dt * 2.2;
    for (const f of this.folk) {
      if (f.sit) f.h.seated(dt);
      else f.h.move(dt, new THREE.Vector2(), null, () => AT.y);
      f.h.root.position.y = AT.y + f.y;
    }
  }

  blips(): { x: number; z: number; kind: 'casino' }[] {
    return this.places.map((p) => ({ x: p.door.x, z: p.door.z, kind: 'casino' as const }));
  }
}
