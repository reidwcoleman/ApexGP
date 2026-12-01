import * as THREE from 'three';
// Scripted self-test of the core loop: move, act (jump, punch, shoot, drive), and HUD.
import { Human } from '../entities/humans';
import { groundAt, isWater } from '../world/map';
import { START, type Game } from './game';

export interface SelfTestResult {
  version: 1;
  steps: { step: string; passed: boolean; detail: string }[];
}

/** Wait until the game clock has advanced by `secs` (works even when frames are slow). */
function waitGame(game: Game, secs: number): Promise<void> {
  const until = game.elapsed + secs;
  return new Promise((res) => {
    const start = performance.now();
    const tick = () => {
      if (game.elapsed >= until || performance.now() - start > secs * 1000 * 6 + 4000) res();
      else setTimeout(tick, 16);
    };
    tick();
  });
}

export async function runSelfTest(game: Game): Promise<SelfTestResult> {
  const steps: SelfTestResult['steps'] = [];
  const inp = game.input;
  const p = game.player;
  await waitGame(game, 0.6);
  // (a quiet start: about one run in three a passing car knocked the player down - and while down they
  // can't walk, jump or punch - so the traffic close by is cleared and the player stood up first)
  const downAtStart = p.down;
  const clearTraffic = () => {
    for (const v of [...game.vehicles]) if (v !== p.vehicle && !v.persistent && v.pos.distanceTo(p.pos) < 30) game.removeVehicle(v);
    p.down = 0;
  };
  clearTraffic();
  // (some runs began in the bay - swimming from the first frame, and the rescue below put the player
  // back at that same wet start, where nobody can jump, punch or fire: start on dry land instead)
  // (the nearest dry road node: the game's START spot sits by a trigger that holds the player
  // controller, and from there the punch never landed)
  const dry = () => {
    let best = { x: START.x, z: START.z }, bd = Infinity;
    for (const n of game.map.nodes) {
      if (isWater(n.x, n.z) || Math.hypot(n.x - START.x, n.z - START.z) < 60) continue;
      const d = Math.hypot(n.x - p.pos.x, n.z - p.pos.z);
      if (d < bd) (bd = d), (best = { x: n.x, z: n.z });
    }
    return best;
  };
  if (p.swimming || isWater(p.pos.x, p.pos.z)) {
    const d0 = dry();
    game.teleport(d0.x, d0.z);
    await waitGame(game, 0.5);
    clearTraffic();
  }

  // ---- move: walk forward (the way with no water in the next 12 m: started by the bay, the walk
  // sometimes went straight into it)
  const sx = p.pos.x, sz = p.pos.z;
  for (const turn of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const yaw = p.yaw + turn;
    let wet = false;
    for (let d = 1; d <= 12; d++) if (isWater(sx + Math.sin(yaw) * d, sz + Math.cos(yaw) * d)) wet = true;
    if (!wet) {
      p.yaw = yaw;
      break;
    }
  }
  game.playerCtl.camYaw = p.yaw;
  inp.virtual.add('KeyW');
  await waitGame(game, 1.5);
  inp.virtual.delete('KeyW');
  await waitGame(game, 0.2);
  const walked = Math.hypot(p.pos.x - sx, p.pos.z - sz);
  steps.push({ step: 'move', passed: walked > 2, detail: `walked ${walked.toFixed(1)} m forward in 1.5 s${downAtStart > 0 ? ' (was knocked down at the start)' : ''}` });

  clearTraffic();
  // (and back on dry land: started by the bay, the walk forward sometimes ended in the water, where
  // nobody can jump, punch or shoot)
  if (p.swimming) {
    const d1 = isWater(sx, sz) ? dry() : { x: sx, z: sz };
    game.teleport(d1.x, d1.z);
    await waitGame(game, 0.5);
  }
  // ---- act: jump, punch a pedestrian, drive a car
  let maxY = p.pos.y;
  const y0 = p.pos.y;
  inp.press('Space');
  for (let i = 0; i < 12; i++) {
    await waitGame(game, 0.05);
    maxY = Math.max(maxY, p.pos.y);
  }
  const jumped = maxY - y0;
  await waitGame(game, 0.6);

  // (at the player's own height and with nobody else within reach: the jump sometimes lands the player
  // on a step or a planter, and a target put at street level below was out of the punch's reach)
  for (const h of [...game.npcs]) if (Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 4) game.removeNpc(h);
  const ped = new Human('ped');
  const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  // (0.8 m: at 1.0 the two bodies pushed apart to ~1.4 m before the swing landed, out of reach)
  ped.pos.set(p.pos.x + fx * 0.8, p.pos.y, p.pos.z + fz * 0.8);
  ped.state = 'idle';
  ped.health = ped.maxHealth = 60;
  game.addNpc(ped);
  // (face them square, camera too: the player turns toward the camera's heading when idle, and from
  // the start spot that swung them off the target - the punch needs it within ~60 degrees ahead)
  p.yaw = Math.atan2(ped.pos.x - p.pos.x, ped.pos.z - p.pos.z);
  game.playerCtl.camYaw = p.yaw;
  const h0 = ped.health;
  // (a swing still cooling down ignores the click: the jump's landing, or a vault, can leave one running)
  (game.playerCtl as unknown as { punchCd: number }).punchCd = 0;
  const near0 = game.humans.filter((h) => h !== p && Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 3).map((h) => [h, h.health] as const);
  inp.press('Mouse0');
  await waitGame(game, 0.3);
  const punched = ped.health < h0;
  const nearS = near0.map(([h, hp]) => `${h === ped ? 'PED' : h.kind}:${Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z).toFixed(1)}:${hp}->${h.health}`).join(',');
  const pState = `near ${nearS} w ${p.weapon} cd ${((game.playerCtl as unknown as { punchCd: number }).punchCd ?? 0).toFixed(2)} dot ${((Math.sin(p.yaw) * (ped.pos.x - p.pos.x) + Math.cos(p.yaw) * (ped.pos.z - p.pos.z)) / Math.max(0.01, Math.hypot(ped.pos.x - p.pos.x, ped.pos.z - p.pos.z))).toFixed(2)} dy ${(ped.pos.y - p.pos.y).toFixed(2)} down ${ped.down.toFixed(1)} swim ${p.swimming} ground ${p.onGround} y ${p.pos.y.toFixed(2)} ped ${ped.pos.y.toFixed(2)} d ${Math.hypot(ped.pos.x - p.pos.x, ped.pos.z - p.pos.z).toFixed(2)} at ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)}`;
  // some people swing back now (reactions); take this one away so the rest of the test is deterministic
  game.removeNpc(ped);

  // pistol: give one and fire
  game.loadout.owned.add('pistol');
  game.loadout.clip.pistol = 12;
  game.loadout.reserve.pistol = 24;
  game.weapons.select('pistol');
  game.loadout.cooldown = 0;
  await waitGame(game, 0.1);
  inp.press('Mouse0');
  await waitGame(game, 0.3);
  const fired = game.loadout.clip.pistol < 12;
  game.weapons.select('fist');

  // drive: spawn a sedan next to the player, press F, hold W
  // (clear the street first: cars within 60 m, since one arriving at speed during the 2 s drive could hit the test car; people within 25 m)
  for (const u of [...game.vehicles]) if (u.driver !== 'player' && Math.hypot(u.pos.x - p.pos.x, u.pos.z - p.pos.z) < 60) game.removeVehicle(u);
  for (const h of [...game.npcs]) if (Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z) < 25) game.removeNpc(h);
  // in the right-hand lane of the nearest long straight road, pointing along it (it used to be parked
  // 6 m beside wherever the player stood, on the player's heading - some runs that was nose-up against
  // a building and the car 'drove 0.0 m')
  const map = game.map;
  let best = { d: 1e9, x: p.pos.x, z: p.pos.z, h: p.yaw };
  for (const e of map.edges) {
    const A = map.nodes[e.a], B = map.nodes[e.b];
    const len = Math.hypot(B.x - A.x, B.z - A.z);
    if (len < 60) continue;
    const dx = (B.x - A.x) / len, dz = (B.z - A.z) / len;
    const x = A.x + dx * 20 - dz * 3, z = A.z + dz * 20 + dx * 3;
    const d = Math.hypot(x - p.pos.x, z - p.pos.z);
    if (d < best.d && !map.colliders.raycast(x, groundAt(x, z) + 0.8, z, dx, 0, dz, 25, true)) best = { d, x, z, h: Math.atan2(dx, dz) };
  }
  for (const u of [...game.vehicles]) if (u.driver !== 'player' && Math.hypot(u.pos.x - best.x, u.pos.z - best.z) < 60) game.removeVehicle(u);
  for (const h of [...game.npcs]) if (Math.hypot(h.pos.x - best.x, h.pos.z - best.z) < 25) game.removeNpc(h);
  const car = game.spawnCar('sedan', best.x, best.z, best.h);
  car.persistent = true;
  await waitGame(game, 0.2);
  // step towards it like a player would
  game.playerCtl.camYaw = p.yaw;
  inp.virtual.add('KeyD');
  await waitGame(game, 0.3);
  inp.virtual.delete('KeyD');
  // stand at its door (traffic now includes vans, buses and bikes, so another vehicle can be nearer)
  const door = car.doorPos(new THREE.Vector3());
  p.pos.set(door.x, groundAt(door.x, door.z), door.z);
  await waitGame(game, 0.2);
  inp.press('KeyF');
  await waitGame(game, 1.6);
  const entered = p.vehicle === car;
  const c0x = car.pos.x, c0z = car.pos.z;
  inp.virtual.add('KeyW');
  await waitGame(game, 1.0);
  // what the car is doing half way (for a failure report)
  let near = '';
  for (const u of game.vehicles) if (u !== car && Math.hypot(u.pos.x - car.pos.x, u.pos.z - car.pos.z) < 8) near += u.type + '@' + Math.hypot(u.pos.x - car.pos.x, u.pos.z - car.pos.z).toFixed(1) + ' ';
  const ahead = game.map.colliders.raycast(car.pos.x, car.pos.y + 0.8, car.pos.z, car.fwdX(), 0, car.fwdZ(), 20, true);
  near += ahead ? `wall@${ahead.t.toFixed(1)}` : '';
  const mid = `[hand ${car.input.hand} sink ${car.sinking} hp ${Math.round(car.health)} thr ${car.input.thr.toFixed(2)} drv ${car.driver} pv ${p.vehicle === car} air ${car.airborne} wreck ${car.wrecked} y ${car.pos.y.toFixed(2)} g ${groundAt(car.pos.x, car.pos.z, car.pos.y + 1).toFixed(2)} sp ${car.speed.toFixed(1)} near ${near || '-'} at ${car.pos.x.toFixed(0)},${car.pos.z.toFixed(0)}]`;
  await waitGame(game, 1.0);
  inp.virtual.delete('KeyW');
  const drove = Math.hypot(car.pos.x - c0x, car.pos.z - c0z);
  const topSpeed = car.speed;
  inp.press('KeyF');
  await waitGame(game, 0.8);
  const exited = p.vehicle === null;
  steps.push({
    step: 'act',
    passed: jumped > 0.4 && punched && fired && entered && drove > 5,
    detail: `${[jumped > 0.4 ? '' : 'jump', punched ? '' : 'punch', fired ? '' : 'pistol', entered ? '' : 'enter', drove > 5 ? '' : 'drive'].filter(Boolean).map((x) => 'FAILED-' + x + ' ').join('')}jumped ${jumped.toFixed(2)} m, punch ${punched ? 'hit' : 'missed [' + pState + ']'} (ped hp ${h0}->${Math.round(ped.health)}), pistol ${fired ? 'fired' : 'did not fire'}, entered car ${entered}, drove ${drove.toFixed(1)} m reaching ${(topSpeed * 2.237).toFixed(0)} mph, exited ${exited}${drove > 5 ? '' : ' ' + mid}`,
  });

  // ---- wanted: punching raised heat?
  steps.push({ step: 'wanted', passed: game.wanted.level > 0 || game.wanted.heat > 0, detail: `wanted level ${game.wanted.level}, heat ${game.wanted.heat.toFixed(1)} after assault` });

  // ---- hud
  await waitGame(game, 0.3);
  const q = (s: string) => document.querySelector(s) as HTMLElement | null;
  const cashTxt = q('#cash')?.textContent ?? '';
  const hpW = parseFloat(q('#hp > div')?.style.width ?? '0');
  const stars = document.querySelectorAll('#stars svg').length;
  const mini = q('#mini canvas') as HTMLCanvasElement | null;
  let miniPainted = false;
  if (mini) {
    const px = mini.getContext('2d')!.getImageData(mini.width / 2 - 40, mini.height / 2 - 40, 80, 80).data;
    let sum = 0;
    for (let i = 0; i < px.length; i += 4) sum += px[i] + px[i + 1] + px[i + 2];
    miniPainted = sum > 0;
  }
  const hudOk = cashTxt.startsWith('$') && hpW > 0 && stars === 5 && miniPainted && game.hud.drawn.speedo;
  steps.push({ step: 'hud', passed: hudOk, detail: `cash "${cashTxt}", health bar ${hpW.toFixed(0)}%, ${stars} wanted stars, minimap ${miniPainted ? 'drawn' : 'blank'}, speedometer ${game.hud.drawn.speedo ? 'shown in car' : 'never shown'}` });

  // ---- world: traffic and pedestrians present
  const traffic = game.vehicles.filter((v) => v.driver === 'npc').length;
  const peds = game.npcs.filter((h) => h.kind === 'ped').length;
  steps.push({ step: 'world', passed: traffic > 3 && peds > 3, detail: `${traffic} AI cars and ${peds} pedestrians active` });
  return { version: 1, steps };
}
