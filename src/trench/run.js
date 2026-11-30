// Mission I, Part Two — The Run. Dive onto the Aegis Platform, drop into the equatorial trench, outrun Warden Kessik's
// Talons, thread the gantries under fire and put one torpedo down a thermal vent four metres wide.
import * as THREE from 'three';
import { A } from './assets.js';

const TW = 25, TD = 45, SEG = 100, NSEG = 42, LEN = NSEG * SEG; // trench half-width, depth, segment length
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const hash = (k) => { const s = Math.sin(k * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const BRIDGES = [[700, -30], [1200, -14], [1700, -34], [2150, -22], [2600, -12], [2950, -32], [3350, -20], [3800, -30]];

export const RUN = { id: 'run', mode: 'space', env: 'station', chapter: 'Mission I — The Run', exposure: 1.0, playerModel: 'wren', camOff: [3.4, -15, 0.6], buildEnv };

// far plating: the same language as the baked tiles (grey panels, warning plates, window lights), drawn once
function panelTextures() {
  const N = 1024, c = document.createElement('canvas'), e = document.createElement('canvas');
  c.width = c.height = e.width = e.height = N;
  const x = c.getContext('2d'), y = e.getContext('2d');
  x.fillStyle = '#4a4d52'; x.fillRect(0, 0, N, N);
  y.fillStyle = '#000'; y.fillRect(0, 0, N, N);
  let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 1400; i++) {
    const w = 10 + r() * 70, h = 8 + r() * 46, px = r() * N, py = r() * N;
    const v = 90 + r() * 80;
    x.fillStyle = r() < 0.025 ? '#8a7020' : `rgb(${v},${v + 3},${v + 7})`; x.fillRect(px, py, w, h);
    x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 1.5; x.strokeRect(px, py, w, h);
    if (r() < 0.12) { x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(px + w * 0.6, py, w * 0.4, h); }
  }
  for (let i = 0; i < 420; i++) {
    const px = r() * N, py = r() * N, w = r() < 0.7 ? 6 + r() * 16 : 2, h = 2;
    const red = r() < 0.12;
    y.fillStyle = red ? '#ff3a1c' : '#ffe2b0'; y.fillRect(px, py, w, h);
    x.fillStyle = red ? '#ff6040' : '#fff0d0'; x.fillRect(px, py, w, h);
  }
  const mk = (cv) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  return [mk(c), mk(e)];
}

function buildEnv(S) {
  const g = S.g, scene = g.scene;
  const st = A.models.station.scene;
  const mesh = (n) => { let m = null; st.traverse((o) => { if (!m && o.isMesh && (o.name === n || o.parent?.name === n)) m = o; }); return m; };
  const inst = (src, n) => {
    const im = new THREE.InstancedMesh(src.geometry, src.material, n);
    im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    return im;
  };
  const R = (S.run = { t: 0, chasers: [], turrets: [], bridges: [], towers: [], passes: 0 });
  // trench walls: three variants, pooled around the camera
  R.seg = [0, 1, 2].map((i) => inst(mesh('Segment' + i), 16));
  // surface plating
  R.tile = inst(mesh('Tile'), 48);
  const [pm, pe] = panelTextures();
  const far = new THREE.MeshStandardMaterial({ map: pm, emissiveMap: pe, emissive: 0xffffff, emissiveIntensity: 2.2, roughness: 0.8, metalness: 0.15, color: 0xffffff });
  pm.repeat.set(60, 60); pe.repeat.set(60, 60);
  for (const sx of [-1, 1]) {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), far);
    pl.rotation.x = -Math.PI / 2; pl.position.set(sx * (6000 + TW + 2), -1.2, LEN / 2); pl.receiveShadow = true; scene.add(pl);
  }
  // the strip ahead of the trench mouth and past the bulkhead is solid platform too
  for (const [z0, z1] of [[-6000, -6], [LEN + 6, LEN + 6000]]) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(2 * TW + 8, z1 - z0), far.clone());
    st.material.map = pm.clone(); st.material.emissiveMap = pe.clone();
    for (const t of [st.material.map, st.material.emissiveMap]) { t.repeat.set(0.3, (z1 - z0) / 200); t.needsUpdate = true; }
    st.rotation.x = -Math.PI / 2; st.position.set(0, -1.2, (z0 + z1) / 2); st.receiveShadow = true; scene.add(st);
  }
  // trench ends: the bulkhead and vent at the far end, a plain wall where it starts
  const port = mesh('Port').clone(); port.position.set(0, 0, LEN); scene.add(port);
  const pg = mesh('PortGlow'); if (pg) { const o = pg.clone(); o.material = o.material.clone(); o.material.toneMapped = false; o.position.set(0, 0, LEN); scene.add(o); R.portGlow = o; }
  const start = new THREE.Mesh(new THREE.BoxGeometry(2 * TW + 8, TD + 4, 6), far); start.position.set(0, -TD / 2 - 1, -3); scene.add(start);
  R.vent = { kind: 'port', p: V(0, -TD + 1, LEN - 18), r: 6, hp: 1, maxHp: 1, alive: true, missileOnly: true, objective: false, name: 'Thermal vent' };
  // gantries across the trench
  const bsrc = mesh('Bridge');
  for (const [z, y] of BRIDGES) { const b = bsrc.clone(); b.position.set(0, y, z); scene.add(b); R.bridges.push({ z, y, o: b }); }
  // rim turrets, alternating sides
  const tb = mesh('TurretBase'), th = mesh('TurretHead');
  for (let z = 300; z < LEN - 150; z += 165) {
    const sx = ((z / 165) | 0) % 2 ? 1 : -1;
    const base = tb.clone(); base.position.set(sx * (TW + 6), 0, z); scene.add(base);
    const head = th.clone(); head.position.set(sx * (TW + 6), 3.1, z); scene.add(head);
    const t = { kind: 'turret', p: head.position.clone().add(V(0, 1.6, 0)), r: 4.5, hp: 50, maxHp: 50, alive: true, noLock: true, head, base, fireT: 1 + hash(z) * 2, name: 'Turret',
      onDeath: () => { head.visible = false; g.fx.explosion(head.position.clone(), 2.2); } };
    R.turrets.push(t); S.targets.push(t);
  }
  // surface towers
  R.tower = inst(mesh('Tower'), 24);
  for (let k = 0; k < 60; k++) {
    const side = k % 2 ? 1 : -1;
    R.towers.push({ x: side * (TW + 60 + hash(k) * 500), z: -1200 + k * 95 + hash(k + 9) * 60 });
  }
  // light the trench: a cool fill from above and the sun raking across
  scene.add(new THREE.HemisphereLight(0x8fa4c8, 0x201810, 0.55));
  S.sun.intensity = 3.4;
  // put the player high above the platform, nose down toward the trench mouth
  S.pos.set(0, 900, -1900);
  S.quat.setFromUnitVectors(V(0, 0, 1), V(0, -900, 1900).normalize());
  S.camQ.copy(S.quat); S.camPos.copy(S.pos);
  S.speed = 90; S.vel.set(0, 0, 90).applyQuaternion(S.quat);
  S.setCheckpoint();
  S.envUpdate = (dt) => update(S, dt);
  S.customLancer = (L, dt) => chase(S, L, dt);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1);
function update(S, dt) {
  const R = S.run, g = S.g, cam = g.camera;
  R.t += dt;
  // ---- streaming: segments, tiles, towers around the camera
  const k0 = Math.floor(cam.position.z / SEG) - 3;
  const used = [0, 0, 0];
  for (let i = 0; i < 16; i++) {
    const k = k0 + i;
    if (k < 0 || k >= NSEG) continue;
    const v = Math.floor(hash(k) * 3);
    R.seg[v].setMatrixAt(used[v]++, _m.makeTranslation(0, 0, k * SEG));
  }
  R.seg.forEach((im, v) => { im.count = used[v]; im.instanceMatrix.needsUpdate = true; });
  let n = 0;
  const tz0 = Math.floor(cam.position.z / 200) * 200 - 600;
  for (let zi = 0; zi < 8; zi++) for (const j of [0, 1, 2]) for (const sx of [-1, 1]) {
    if (n >= 48) break;
    const x = sx * (TW + 2 + 100 + j * 200), z = tz0 + zi * 200;
    _q.setFromAxisAngle(V(0, 1, 0), ((zi + j) % 4) * Math.PI / 2);
    R.tile.setMatrixAt(n++, _m.compose(V(x, 0, z), _q, _s));
  }
  R.tile.count = n; R.tile.instanceMatrix.needsUpdate = true;
  n = 0;
  for (const t of R.towers) {
    if (Math.abs(t.z - cam.position.z) > 1400 || n >= 24) continue;
    R.tower.setMatrixAt(n++, _m.makeTranslation(t.x, 0, t.z));
  }
  R.tower.count = n; R.tower.instanceMatrix.needsUpdate = true;
  if (R.portGlow) R.portGlow.material.emissiveIntensity = 10 + Math.sin(R.t * 6) * 4;
  // ---- collisions: the platform is solid, the trench is a slot cut into it
  const p = S.pos, v = S.vel;
  const was = R.inTrench;
  R.inTrench = Math.abs(p.x) < TW && p.y < 0 && p.z > 0 && p.z < LEN;
  const hit = (n, dmg) => {
    const into = v.dot(n);
    if (into < 0) v.addScaledVector(n, -into * 1.5);
    S.quat.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), v.clone().normalize()), 0.5);
    if (!S.dead && (R.scrapeT ?? 0) <= 0) { S.damage(dmg, p.clone()); R.scrapeT = 0.4; g.fx.sparks(p.clone().addScaledVector(n, -2), 30, [1, 0.7, 0.4], 20); g.fx.shake = Math.max(g.fx.shake, 0.8); g.audio.clank?.(0.8); }
  };
  R.scrapeT = (R.scrapeT ?? 0) - dt;
  if (p.y < 0 && p.z > -3 && p.z < LEN) {
    if (Math.abs(p.x) < TW) {
      if (Math.abs(p.x) > TW - 4) { p.x = Math.sign(p.x) * (TW - 4); hit(V(-Math.sign(p.x), 0, 0), 14); }
      if (p.y < -TD + 4) { p.y = -TD + 4; hit(V(0, 1, 0), 18); }
    } else if (was) { p.x = Math.sign(p.x) * (TW - 4); hit(V(-Math.sign(p.x), 0, 0), 14); }
    else if (p.y > -6) { p.y = 3; hit(V(0, 1, 0), 18); }
  } else if (p.y < 3 && (Math.abs(p.x) > TW || p.z < 0 || p.z > LEN)) { p.y = 3; hit(V(0, 1, 0), 18); }
  if (p.z < 4 && p.z > -6 && p.y < 0 && Math.abs(p.x) < TW) { p.z = 4; hit(V(0, 0, 1), 18); }
  // the bulkhead at the end of the run
  if (p.z > LEN - 2 && p.z < LEN + 8 && p.y < 4 && Math.abs(p.x) < TW + 6) { p.z = LEN - 3; hit(V(0, 0, -1), 45); }
  for (const b of R.bridges) if (Math.abs(p.z - b.z) < 5 && Math.abs(p.y - b.y) < 3.2 && Math.abs(p.x) < TW) { p.y = b.y + (p.y > b.y ? 3.4 : -3.4); hit(V(0, Math.sign(p.y - b.y), 0), 30); }
  for (const t of R.towers) if (Math.abs(p.x - t.x) < 8 && Math.abs(p.z - t.z) < 8 && p.y < 70) { p.x += Math.sign(p.x - t.x || 1) * 2; hit(V(Math.sign(p.x - t.x || 1), 0, 0), 30); }
  // ---- turrets track and fire at Kael in a forward arc
  for (const t of R.turrets) {
    if (!t.alive) continue;
    const to = p.clone().sub(t.p), d = to.length();
    if (d > 650) continue;
    t.head.rotation.y = Math.atan2(to.x, to.z) + Math.PI;
    t.fireT -= dt;
    if (t.fireT <= 0 && !S.dead) {
      t.fireT = 0.9 + Math.random() * 0.9;
      const lead = S.vel.clone().multiplyScalar(d / 420);
      const dir = p.clone().add(lead).sub(t.p).normalize();
      dir.x += (Math.random() - 0.5) * 0.05; dir.y += (Math.random() - 0.5) * 0.05;
      S.fire(t.p.clone(), dir.normalize(), 'enemy', 420, 5, 'enemy');
      g.audio.blaster?.('enemy', d * 0.1, 0);
    }
  }
}

// Talons in the trench: hold a slot behind and above Kael, jink, and fire in bursts
function chase(S, L, dt) {
  const P = S.pos, g = S.g;
  L.t = (L.t ?? 0) + dt;
  const slot = P.clone().add(V(L.ox + Math.sin(L.t * 1.3 + L.ox) * 4, L.oy + Math.cos(L.t * 0.9) * 2, -L.dist));
  if (S.run.inTrench || L.p.y < 0) { slot.x = THREE.MathUtils.clamp(slot.x, -TW + 6, TW - 6); slot.y = THREE.MathUtils.clamp(slot.y, -TD + 6, -5); }
  const want = S.vel.clone().add(slot.sub(L.p).multiplyScalar(1.4));
  if (want.length() > 260) want.setLength(260);
  L.vel = L.vel ? L.vel.lerp(want, Math.min(1, dt * 3)) : want;
  L.p.addScaledVector(L.vel, dt);
  const look = P.clone().sub(L.p).normalize();
  L.q.slerp(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), look), Math.min(1, dt * 4));
  L.obj.position.copy(L.p); L.obj.quaternion.copy(L.q);
  L.fireT -= dt;
  const d = P.distanceTo(L.p);
  if (L.fireT <= 0 && d < 420 && !S.dead) {
    if (L.burst <= 0) L.burst = L.ace ? 5 : 3;
    L.burst--;
    L.fireT = L.burst > 0 ? 0.12 : (L.ace ? 1.0 : 1.6) + Math.random();
    const dir = P.clone().addScaledVector(S.vel, d / 380).sub(L.p).normalize();
    dir.x += (Math.random() - 0.5) * 0.035; dir.y += (Math.random() - 0.5) * 0.035;
    for (const sx of [-1, 1]) S.fire(L.p.clone().add(V(sx * 2.5, 0, 0).applyQuaternion(L.q)), dir.clone(), 'enemy', 380, L.ace ? 5 : 4, 'enemy');
    g.audio.blaster?.('enemy', d * 0.1, 0);
  }
}

export function spawnChasers(S, n, ace) {
  const out = S.spawnLancers(n, S.pos.clone().add(V(0, 60, -500)), 60);
  out.forEach((L, i) => {
    Object.assign(L, { custom: true, ox: (i - (n - 1) / 2) * 9, oy: 6 + (i % 2) * 5, dist: 130 + i * 35, vel: S.vel.clone() });
    if (ace && i === 0) Object.assign(L, { ace: true, hp: 320, maxHp: 320, name: 'Warden Kessik', dist: 110, ox: 0 });
  });
  return out;
}

// ---------------------------------------------------------------- the script
export async function runScript(D) {
  const g = D.g, S = g.space, R = S.run;
  D.chapter(RUN.chapter);
  D.objective('Dive into the equatorial trench');
  g.audio.music(true, 'explore');
  g.audio.intensity = 0.7;
  const mouth = { kind: 'waypoint', p: V(0, -18, 40), r: 0.01, hp: 1, maxHp: 1, alive: true, missileOnly: true, objective: true, noLock: true, name: 'Trench' };
  S.targets.push(mouth);
  S.spawnWrens(3, { position: S.pos.clone().add(V(0, 40, -120)), quaternion: S.quat.clone() });
  S.wrens.forEach((w, i) => { w.name = ['Ash Two', 'Ash Three', 'Ash Four'][i]; });
  await D.wait(1.0);
  D.say([['command', 'Ash Squadron, Aegis Platform dead ahead. The trench runs four kilometres along its spine. The vent is at the far end.'],
    ['vex', 'Look at the size of that thing.'], ['lead', 'Cut the chatter, Two. Stay on my wing.']]);
  D.prompt('<b>Mouse</b> steer &nbsp; <b>W/S</b> throttle &nbsp; <b>A/D</b> roll &nbsp; <b>Shift</b> boost &nbsp; <b>Click</b> cannons', 8);
  const screen = S.spawnLancers(5, V(0, 300, -600), 300);
  await D.until(() => R.inTrench || S.pos.z > 300);
  mouth.alive = false;
  S.setCheckpoint();
  D.objective('Fly the trench to the thermal vent', true);
  D.say([['lead', 'I am in. Ash Two, Three, on me. Stay low.'], ['ilse', 'Right behind you, Lead.']]);
  S.wrens.forEach((w, i) => { w.slot = [[0, 9, -40], [-7, 15, -62], [7, 20, -84]][i]; w.prey = null; w.noPrey = true; });
  await D.until(() => S.pos.z > 800);
  const ch = spawnChasers(S, 3, true);
  g.hud.feed?.('TALONS ON YOUR TAIL', 'warn');
  D.say([['kessik', 'Three ships in my trench. I will take them myself. Wing, close up.'], ['vex', 'Fighters behind us! Coming in fast!']]);
  await D.until(() => S.pos.z > 1700);
  // Kessik picks off Ash Three
  const w3 = S.wrens[1];
  if (w3?.alive) { w3.alive = false; w3.dieT = 0; w3.spinAx = V(1, 0.3, 0).normalize(); g.fx.explosion(w3.p.clone(), 2.6); }
  D.say([['ilse', 'I am hit! I cannot hold it!'], ['lead', 'Three!'], ['vex', 'She is gone, Lead. Keep going.']]);
  await D.until(() => S.pos.z > 2600);
  D.say([['vex', 'I cannot shake him! He is right on me!'], ['lead', 'Two, break off. That is an order.']]);
  const w2 = S.wrens[0];
  setTimeout(() => { if (w2?.alive) { w2.alive = false; w2.dieT = 0; w2.spinAx = V(0, 0.4, 1).normalize(); g.fx.explosion(w2.p.clone(), 2.0); } }, 3500);
  // the shot
  let done = false;
  while (!done) {
    await D.until(() => S.pos.z > LEN - 1100 || S.dead);
    R.vent.alive = true; R.vent.hp = 1; R.vent.objective = true;
    if (!S.targets.includes(R.vent)) S.targets.push(R.vent);
    D.objective('Torpedo the thermal vent — lock with Q', true);
    D.prompt('Line up on the vent and press <b>Q</b> for torpedoes, then <b>pull up</b> before the bulkhead', 6);
    D.say([['command', 'Vent coming up, Lead. You have one pass.']]);
    R.vent.onDeath = () => { done = true; };
    await D.until(() => done || S.pos.z > LEN + 20 || S.pos.y > 60 && S.pos.z > LEN - 200);
    if (done) break;
    // missed: around again
    D.say([['lead', 'Negative, it just impacted on the surface.'], ['command', 'Bring it around, Lead. Second pass.']]);
    D.objective('Missed — come around for another pass', true);
    await D.wait(3);
    S.pos.set(0, -22, LEN - 1500); S.quat.identity(); S.camQ.identity(); S.vel.set(0, 0, 110); S.speed = 110; S.camPos.copy(S.pos).add(V(0, 5, -20));
    R.passes++;
    for (const L of ch) if (L.alive) L.p.copy(S.pos).add(V(L.ox, L.oy, -L.dist - 200));
  }
  // it goes in: chain reaction, then the whole platform
  D.objective('Get clear of the platform', true);
  D.say([['lead', 'Torpedoes away... they are in! Pull up!'], ['command', 'Ash Lead, get out of there. Now.']]);
  g.hud.feed?.('DIRECT HIT', 'combo');
  for (const L of S.lancers) if (L.custom && L.alive) { L.custom = false; L.mode = 'break'; L.modeT = 6; L.evadeDir.set(0, 1, 0.3).normalize(); }
  for (let k = 0; k < 14; k++) setTimeout(() => { if (g.space !== S) return; const z = LEN - 30 - k * 140; g.fx.explosion(V((Math.random() - 0.5) * 30, -TD * Math.random(), z), 4 + Math.random() * 4); g.audio.explosion(200, 1.4); g.fx.shake = 0.8; }, 400 + k * 260);
  await D.until(() => S.pos.y > 450 || S.dead);
  await D.wait(1.5);
  // the platform goes
  const flash = document.createElement('div'); flash.className = 'whiteout'; document.body.appendChild(flash);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 3.2, 2.4), transparent: true, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(0, 0, LEN * 0.6); g.scene.add(ring);
  g.audio.explosion(10, 3); g.fx.shake = 2.5;
  let t = 0;
  await D.until((dt) => { t += dt; ring.scale.setScalar(200 + t * 3500); ring.material.opacity = Math.max(0, 1 - t / 5); flash.style.opacity = String(Math.max(0, 1 - t / 2.5)); return t > 5; });
  flash.remove();
  D.say([['command', 'The platform is gone. Ash Lead, come home.'], ['lead', 'Copy, Command. Coming home.']]);
  await D.wait(4);
  D.complete(null);
}
