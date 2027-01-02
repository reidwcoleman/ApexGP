import * as THREE from 'three';
import type { MapLook } from './looks.ts';

/**
 * What moves in the sky over the park: an airship circling with a scrolling sign, a few hot-air balloons
 * drifting past the trees, birds wheeling. (Neo Tokyo's movers, the train, the koi and the traffic, are
 * part of its world: world.ts.) Authored in the simulation frame (cm, z up) under the arena root.
 */

export interface Spectacle {
  group: THREE.Group;
  /** t seconds, day 1 … 0 night */
  update(t: number, day: number): void;
}

const TAU = Math.PI * 2;
const std = (color: number | THREE.Color, rough = 0.6, metal = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0;
    s ^= s + Math.imul(s ^ (s >>> 7), 61 | s);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

/** a glowing dot that always faces you (lamps, burners, nav lights) */
let dotTex: THREE.CanvasTexture | null = null;
function dot(color: THREE.Color, size: number): THREE.Sprite {
  if (!dotTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d')!;
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, 64, 64);
    dotTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}

/** an LED sign: a strip of text scrolling along (the texture repeats round) */
function signTexture(words: string[], h = 128): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = h;
  const x = c.getContext('2d')!;
  x.fillStyle = '#04060c';
  x.fillRect(0, 0, c.width, h);
  x.font = `italic 900 ${Math.round(h * 0.62)}px "Titillium Web", Arial, sans-serif`;
  x.textBaseline = 'middle';
  let px = 30;
  let k = 0;
  while (px < c.width) {
    const w = words[k % words.length];
    x.fillStyle = ['#3d8bff', '#ff8a2a', '#ffffff', '#ffd34a'][k % 4];
    x.fillText(w, px, h * 0.54);
    px += x.measureText(w).width + 70;
    k++;
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// ------------------------------------------------------------------ the airship
function airship(radius: number, z: number): Spectacle {
  const grp = new THREE.Group();
  const ship = new THREE.Group();
  grp.add(ship);
  const L = 3200;
  const body = new THREE.SphereGeometry(1, 40, 20);
  body.scale(L / 2, L * 0.13, L * 0.13);
  ship.add(new THREE.Mesh(body, std(0xe9edf3, 0.35, 0.1)));
  // fins in team colours, a gondola underneath
  const finM = [std(0x1d5ae6, 0.4), std(0xff6a10, 0.4)];
  for (let k = 0; k < 4; k++) {
    const f = new THREE.Mesh(new THREE.BoxGeometry(420, 20, 360), finM[k % 2]);
    const a = (k / 4) * TAU;
    f.position.set(-L * 0.42, Math.cos(a) * L * 0.1, Math.sin(a) * L * 0.1);
    f.rotation.x = a;
    ship.add(f);
  }
  const gond = new THREE.Mesh(new THREE.BoxGeometry(520, 150, 140), std(0x23262e, 0.5, 0.4));
  gond.position.set(120, 0, -L * 0.135);
  ship.add(gond);
  // the sign down each flank
  const tex = signTexture(['BOOSTBALL', 'GOAL!', 'SUPERSONIC', 'WHAT A SAVE', 'NITRO LEAGUE']);
  tex.repeat.set(1.5, 1);
  const signM = new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.6, 1.6, 1.6), side: THREE.DoubleSide });
  for (const s of [1, -1]) {
    const g = new THREE.CylinderGeometry(L * 0.132, L * 0.132, L * 0.5, 32, 1, true, s > 0 ? -0.55 : Math.PI - 0.55, 1.1);
    g.rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(g, signM);
    ship.add(m);
  }
  // nav lights
  const red = dot(new THREE.Color(3, 0.3, 0.2), 220);
  red.position.set(0, L * 0.135, 0);
  const green = dot(new THREE.Color(0.3, 3, 0.6), 220);
  green.position.set(0, -L * 0.135, 0);
  const strobe = dot(new THREE.Color(3, 3, 3), 300);
  strobe.position.set(-L * 0.5, 0, 0);
  ship.add(red, green, strobe);
  return {
    group: grp,
    update(t, day) {
      const a = t * 0.045;
      ship.position.set(Math.cos(a) * radius, Math.sin(a) * radius * 1.15, z + Math.sin(t * 0.3) * 200);
      ship.rotation.set(Math.sin(t * 0.4) * 0.03, 0, a + Math.PI / 2);
      tex.offset.x = (t * 0.06) % 1;
      const n = 1 - day;
      red.material.opacity = green.material.opacity = 0.3 + 0.7 * n;
      strobe.material.opacity = (Math.sin(t * 6) > 0.85 ? 1 : 0) * (0.4 + 0.6 * n);
    },
  };
}

// ------------------------------------------------------------------ hot-air balloons
function balloons(n: number, seed: number, r0: number, r1: number, z0: number, z1: number): Spectacle {
  const grp = new THREE.Group();
  const r = rng(seed);
  // a teardrop envelope (lathe) with vertical gores
  const prof: THREE.Vector2[] = [];
  for (let k = 0; k <= 20; k++) {
    const v = k / 20;
    const a = v * Math.PI;
    const rad = Math.sin(a) * (1 - 0.45 * Math.pow(1 - v, 2.2)) + (v < 0.12 ? 0.12 - v : 0) * 0.6;
    prof.push(new THREE.Vector2(Math.max(0.12, rad) * 0.62, -Math.cos(a) * 0.82 + (v < 0.5 ? (0.5 - v) * -0.18 : 0)));
  }
  const env = new THREE.LatheGeometry(prof, 24);
  const palettes = [
    [0xff3d5a, 0xffd34a],
    [0x2f7bff, 0xffffff],
    [0x39e07a, 0xffd34a],
    [0xb44dff, 0x2ee6e6],
    [0xff7a1f, 0x1b1d22],
    [0xffffff, 0xff3d5a],
  ];
  const items: { g: THREE.Group; x: number; y: number; z: number; ph: number; s: number; burn: THREE.Sprite }[] = [];
  for (let k = 0; k < n; k++) {
    const g = new THREE.Group();
    const pal = palettes[k % palettes.length].map((h) => new THREE.Color(h));
    const geo = env.clone();
    const p = geo.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const gore = Math.floor(((Math.atan2(p.getZ(i), p.getX(i)) / TAU + 1) % 1) * 12);
      const c = pal[gore % 2];
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, std(0xffffff, 0.75, 0, { vertexColors: true }));
    g.add(m);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.12), std(0x6b4a2a, 0.9));
    basket.position.z = -1.12;
    g.add(basket);
    const ropes = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints([-1, 1].flatMap((sx) => [-1, 1].flatMap((sy) => [new THREE.Vector3(sx * 0.07, sy * 0.07, -1.06), new THREE.Vector3(sx * 0.16, sy * 0.16, -0.78)]))),
      new THREE.LineBasicMaterial({ color: 0x2a2018 }),
    );
    g.add(ropes);
    const burn = dot(new THREE.Color(3, 1.6, 0.5), 0.35);
    burn.position.z = -0.92;
    g.add(burn);
    const s = 900 + r() * 700;
    g.scale.setScalar(s);
    const a = r() * TAU;
    const d = r0 + (r1 - r0) * r();
    items.push({ g, x: Math.cos(a) * d, y: Math.sin(a) * d, z: z0 + (z1 - z0) * r(), ph: r() * TAU, s, burn });
    grp.add(g);
  }
  return {
    group: grp,
    update(t, day) {
      for (const b of items) {
        // drifting on a slow wind, wrapping round the far side, rising and sinking a little
        const wx = ((b.x + t * 60 + r1) % (2 * r1)) - r1;
        const rr = Math.hypot(wx, b.y);
        const push = rr < r0 ? r0 / Math.max(rr, 1) : 1;
        b.g.position.set(wx * push, b.y * push, b.z + Math.sin(t * 0.15 + b.ph) * 300);
        b.g.rotation.z = t * 0.02 + b.ph;
        // the burner blazes now and then (bright at dusk and night)
        const on = Math.sin(t * 0.7 + b.ph * 3) > 0.6 ? 1 : 0.15;
        b.burn.material.opacity = on * (0.25 + 0.75 * (1 - day));
      }
    },
  };
}

// ------------------------------------------------------------------ birds
function birds(n: number, seed: number, z: number): Spectacle {
  const r = rng(seed);
  const geo = new THREE.BufferGeometry();
  // two wings per bird: a flat V that flaps (one triangle each side)
  const pos = new Float32Array(n * 18);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1a1410, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  const B = Array.from({ length: n }, () => ({ c: [(r() - 0.5) * 20000, (r() - 0.5) * 20000] as [number, number], rad: 1500 + r() * 2500, sp: (0.15 + r() * 0.1) * (r() < 0.5 ? -1 : 1), ph: r() * TAU, z: z + r() * 2500, s: 90 + r() * 60 }));
  const grp = new THREE.Group();
  grp.add(m);
  return {
    group: grp,
    update(t) {
      B.forEach((b, i) => {
        const a = b.ph + t * b.sp;
        const x = b.c[0] + Math.cos(a) * b.rad;
        const y = b.c[1] + Math.sin(a) * b.rad;
        const fx = -Math.sin(a) * Math.sign(b.sp);
        const fy = Math.cos(a) * Math.sign(b.sp);
        const sx = -fy;
        const sy = fx;
        const flap = Math.sin(t * 5 + b.ph * 4) * 0.5 * b.s;
        const o = i * 18;
        const w = b.s * 1.6;
        for (const [k, sd] of [[0, 1], [9, -1]]) {
          pos.set([x + fx * b.s * 0.4, y + fy * b.s * 0.4, b.z, x - fx * b.s * 0.3, y - fy * b.s * 0.3, b.z, x + sx * w * sd, y + sy * w * sd, b.z + flap], o + k);
        }
      });
      (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    },
  };
}

/** the showpieces for an arena (null: none) */
export function buildSpectacle(map: MapLook): Spectacle | null {
  if (map.id !== 'park') return null;
  const parts = [airship(21000, 12500), balloons(5, 3, 26000, 52000, 7000, 15000), birds(16, 7, 5200)];
  const group = new THREE.Group();
  // (in their places from the start: until its first move the airship's sign hung over the centre spot, and the cars
  // mirrored that and not the sky)
  for (const p of parts) {
    group.add(p.group);
    p.update(0, 0);
  }
  return { group, update: (t, d) => parts.forEach((p) => p.update(t, d)) };
}
