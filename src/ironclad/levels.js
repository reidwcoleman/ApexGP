// Level layouts and the story scripts that run them. Everything here is original:
// Kael Varr (bounty hunter), Pip (psionic foundling), Marshal Ressa Holt, Overseer Kreel and his Dominion Legion.
import * as THREE from 'three';

const R = (a) => a * Math.PI / 180;

// ---------------------------------------------------------------- Chapter I: Dusthaven
export const DUSTHAVEN = {
  id: 'dusthaven',
  chapter: 'Chapter I — Dusthaven',
  sky: 'late', skyRot: 2.2, exposure: 1.0,
  sun: { az: 235, el: 32, color: 0xffd6a8, intensity: 3.4 },
  fog: { color: 0xd8a985, density: 0.0042 },
  palette: { sand: 0xd9a46f, rockA: 0xb4683f, rockB: 0xe3b488, rockC: 0x7d4128 },
  path: [[0, -80], [0, -10], [12, 50], [0, 110], [0, 170], [30, 235], [80, 272], [140, 292], [190, 330], [205, 385], [205, 440]],
  basins: [{ x: 0, z: 170, r: 46 }, { x: 0, z: -58, r: 20 }, { x: 140, z: 300, r: 24 }],
  pads: [{ x: 0, z: -58, r: 14, h: 0.3 }],
  width: 12, wallH: 36,
  bounds: { x0: -170, x1: 380, z0: -190, z1: 560 },
  start: { x: 0, z: -45, yaw: 0 },
  props: [
    ['ship', 0, -62, R(180)],
    // canyon dressing
    ['Rock0', -14, 10, 0, 2.2], ['Rock1', 18, 30, 1, 1.6], ['Rock2', -8, 70, 2, 2.6], ['Rock3', 20, 92, 0.5, 1.4], ['Wreck', 6, 22, 0.7, 1],
    ['Rock4', -12, 128, 1.2, 1.8], ['Barrel', 4, 60, 0], ['Barrel', 5.2, 61, 0], ['Crate', -3, 85, 0.3],
    ['Barrel', 2, 96, 0], ['Barrel', 3.1, 96.8, 0], ['Barrel', -9, 101, 0],
    // Dusthaven
    ['Hut', -30, 160, R(80)], ['Hut', 28, 150, R(-70)], ['HutTall', -18, 198, R(150)], ['Hut', 24, 196, R(-140)], ['Hut', -36, 186, R(110)],
    ['HutTall', 34, 175, R(-100)], ['Awning', -12, 160, R(10)], ['Awning', 12, 182, R(-170)],
    ['Barricade', 134, 287, R(110)], ['Barricade', 136, 297, R(70)], ['CrateLong', 132, 303, R(20)], ['Barrel', 135, 292, 0],
    ['Condenser', -6, 150, 0], ['Condenser', 8, 165, 0], ['Condenser', -16, 178, 0], ['Condenser', 16, 205, 0], ['Antenna', -40, 168, 0],
    ['Crate', -8, 172, 0.2], ['Crate', -6.8, 173.4, 0.9], ['CrateLong', 6, 152, R(80)], ['Barrel', 10, 156, 0], ['Barrel', -20, 164, 0],
    ['Barricade', 0, 142, 0], ['Barricade', -14, 190, R(30)], ['Barricade', 16, 188, R(-30)], ['Wreck', 2, 186, 2.1, 1.2],
    ['Crate', 20, 162, 0.5], ['Crate', -24, 176, 1.1], ['CrateLong', -2, 205, R(10)], ['Barrel', 22, 170, 0],
    ['Barrel', -9, 159, 0], ['Barrel', 14, 177, 0], ['Barrel', 15, 178.2, 0], ['Barrel', 1, 194, 0], ['Barrel', 28, 230, 0], ['Barrel', 32, 236, 0],
    ['Rock0', 40, 140, 1, 2.5], ['Rock2', -44, 140, 2.4, 2.2],
    // north pass
    ['Barricade', 52, 262, R(-55)], ['Crate', 62, 268, 0.3], ['Rock1', 70, 255, 0.4, 2], ['Rock3', 96, 290, 1.7, 2.4],
    ['CrateLong', 128, 288, R(15)], ['Barricade', 150, 306, R(20)], ['Crate', 135, 312, 0.7], ['Barrel', 147, 286, 0],
    ['Rock4', 120, 300, 0.2, 1.6], ['Wreck', 168, 318, 0.9, 1.3], ['Rock0', 186, 350, 2.2, 2],
    ['Wall', 196, 420, R(90)], ['Wall', 214, 420, R(90)], ['Tower', 188, 410, 0], ['Lamp', 198, 404, 0], ['Lamp', 212, 404, 0],
    ['Crate', 200, 395, 0.4], ['Barricade', 210, 392, R(5)], ['CrateLong', 194, 380, R(80)],
    ['Barrel', 203, 402, 0], ['Barrel', 204, 403.2, 0], ['Barrel', 148, 298, 0], ['Barrel', 64, 268, 0],
  ],
  villagers: [[-26, 168, R(70)], [-24, 170, R(90)], [26, 158, R(-60)], [-14, 200, R(160)], [20, 192, R(-150)]],
  // the Legion torched the village before Kael arrived
  fires: [[-27, 158, 2.6], [31, 152, 2.2], [2, 186, 1.4], [-33, 188, 1.8], [168, 318, 1.2]],
};

export async function dusthavenScript(D) {
  D.chapter(DUSTHAVEN.chapter);
  D.checkpoint(0, -45, 0);
  D.objective('Head up the canyon to Dusthaven');
  D.music('explore');
  await D.wait(1.2);
  D.say([
    ['holt', "Kael, Dusthaven's beacon went dark an hour ago. If Kreel's Legion got there first, you'll see the smoke."],
    ['kael', 'I see the smoke.'],
    ['pip', '*worried chirp*'],
    ['kael', "Don't look at me like that. We get paid, we leave."],
  ]);
  D.prompt('<b>WASD</b> move &nbsp; <b>Mouse</b> look &nbsp; <b>Shift</b> sprint', 7);
  await D.reach(8, 18, 16);
  D.prompt('Tap <b>Space</b> to jump, hold it in the air to <b>fire the jetpack</b>', 6);
  // ambush at the bend
  await D.reach(10, 48, 18);
  const amb = D.spawn([['grunt', 4, 92, { alert: true }], ['grunt', -6, 98, { alert: true }], ['grunt', 14, 104]]);
  D.say([['kael', 'Legion scouts. Pip, behind me.']]);
  D.prompt('<b>Left click</b> fire &nbsp; <b>Right click</b> aim &nbsp; watch the blaster heat', 6);
  await D.cleared(amb);
  D.checkpoint(4, 100, 0);
  D.prompt('<b>F</b> — Pip\'s pulse knocks soldiers flat &nbsp; <b>Q</b> — wrist rockets', 7);
  await D.wait(7.5);
  D.prompt('<b>G</b> thermal charge &nbsp; <b>C</b> dodge roll &nbsp; <b>V</b> gauntlet strike &nbsp; shoot the <b>red fuel drums</b>', 8);
  await D.reach(0, 130, 18);
  D.objective('Save the old man', true);
  const guards = await D.standoff();
  D.objective('Drive the Legion out of Dusthaven', true);
  D.say([['holt', "Those are Legion colors. Kreel's men."], ['kael', 'Not for long.'], ['kael', 'They parked their fuel next to the huts. Careless.']]);
  const v1 = D.spawn([
    ['grunt', -10, 166], ['grunt', 12, 164, { patrol: [[12, 164], [-4, 170]] }], ['grunt', -22, 176], ['grunt', 18, 178],
    ['grunt', 2, 196], ['warden', -2, 180], ['probe', 10, 170], ['grunt', -30, 194], ['grunt', 30, 186],
  ]);
  D.combatMusic(true);
  v1.push(...guards);
  await D.until(() => D.alive(v1) <= 2);
  D.say([['kael', 'More coming down the north pass.']]);
  const v2 = D.spawn([['grunt', 26, 228, { alert: true }], ['grunt', 34, 232, { alert: true }], ['warden', 30, 238, { alert: true }], ['grunt', 20, 240, { alert: true }]]);
  await D.cleared([...v1, ...v2]);
  D.combatMusic(false);
  D.checkpoint(0, 170, 0);
  D.toast('Dusthaven is free', 'The Legion fell back');
  D.villagersCheer();
  D.pip('Happy', 3);
  await D.wait(2.5);
  // Maro, face to face
  const M = D.maro.obj.position;
  const P = D.g.player;
  D.g.hud.clearSubs();
  P.spawn(new THREE.Vector3(M.x + 0.6, 0, M.z - 3.0), Math.atan2(-0.6, 3.0));
  D.g.pip.place(P.pos.clone().add(new THREE.Vector3(-0.8, 1.7, -0.3)));
  D.maro.obj.rotation.y = Math.atan2(P.pos.x - M.x, P.pos.z - M.z);
  D.maro.actions.Gesture.stop(); D.maro.actions.Idle.reset().play();
  await D.talk([
    ['maro', 'You wear the old iron. An Ironclad. I thought your kind were all ash.'],
    ['kael', 'Not all of us.'],
    ['maro', 'They took our water. And they kept asking about a child. A little one that floats, and glows when it is afraid.'],
    ['pip', '*small, worried trill*'],
    ['maro', 'I built machines for Kreel, once. He is hunting a Lumen, the last of the star-singers. He needs one to wake the Choir.'],
    ['kael', 'The Choir.'],
    ['maro', 'The weapon that burned Teshra. Your world, Ironclad. I know that iron.'],
    ['maro', 'Kreel took my sons to dig his Foundry. Whatever he is building up there, it is almost finished.'],
    ['pip', '*small, unhappy trill*'],
    ['kael', 'Then he does not get this one. Or your sons.'],
  ], P.pos.clone(), M.clone());
  D.cineOff();
  D.g.lockControls = false;
  // Maro's speeder: a chase up the north pass
  const g = D.g;
  const bike = g.spawnBike(7, 160, Math.atan2(23, 75));
  bike.rideable = true;
  D.say([['maro', 'Take my speeder. The north pass is long, and the Legion rides it.'], ['kael', 'I will bring it back.'], ['maro', 'Bring my sons back. Keep the speeder.']]);
  D.objective('Take Maro\'s speeder', true);
  D.prompt('Walk to the speeder and press <b>E</b> to ride', 8);
  await D.until(() => g.ride === bike);
  D.checkpoint(10, 168, Math.atan2(23, 75));
  D.objective('Ride the north pass to Kreel\'s Foundry', true);
  D.prompt('<b>Mouse</b> steer &nbsp; <b>W/S</b> throttle &nbsp; <b>A/D</b> slide &nbsp; <b>Shift</b> boost &nbsp; <b>Click</b> nose guns &nbsp; ram them into the walls', 9);
  await D.reach(26, 225, 22);
  const back = new THREE.Vector3(-Math.sin(P.yaw), 0, -Math.cos(P.yaw));
  const chasers = [-1, 1, -1].map((sd, i) => { const p = P.pos.clone().addScaledVector(back, 26 + i * 8).add(new THREE.Vector3(sd * 4, 0, 0)); return g.spawnEnemyBike(p.x, p.z, P.yaw, { side: sd, lead: 3 + i * 4 }); });
  const s1 = D.spawn([['turret', 66, 248, { y: 'ledge' }]]);
  D.combatMusic(true);
  D.say([['holt', 'Legion speeders on your tail, Kael! Three of them!'], ['kael', 'I see them.'], ['holt', 'And a turret on the ledge. Keep moving.']]);
  await D.reach(80, 272, 24);
  const ahead = [g.spawnEnemyBike(118, 292, Math.atan2(-38, -20), { side: 1, lead: 10 }), g.spawnEnemyBike(124, 296, Math.atan2(-44, -24), { side: -1, lead: 14 })];
  D.say([['kael', 'Two more, coming head on.']]);
  // the token, while the canyon walls blur past
  D.until(() => [...chasers, ...ahead].every((b) => !b.alive)).then(() => D.say([
    ['pip', '*curious chirp*'],
    ['kael', "Hands off. That's not a toy."],
    ['kael', "It's from Teshra. When they pulled me out of the ash, someone put it in my hand. I never found out who."],
    ['pip', '*soft trill*'],
    ['kael', 'Fine. You can hold it. Just until we are out of this canyon.'],
  ])).catch(() => {});
  await D.reach(125, 292, 20);
  // Legion roadblock: the speeder stops here, any surviving riders jump off and fight on foot
  D.objective('The Legion blocked the pass', true);
  g.lockControls = true;
  await D.wait(1.2);
  if (g.ride) g.ride.dismount();
  bike.rideable = false;
  g.lockControls = false;
  for (const b of [...chasers, ...ahead]) if (b.alive) { const e = g.spawnEnemy('grunt', b.pos.x, b.pos.z, { alert: true }); b.rider.obj.visible = false; b.alive = false; b.target.alive = false; g.world.targets.delete(b.target); s1.push(e); }
  D.checkpoint(118, 288, R(70));
  const s2 = D.spawn([['grunt', 145, 302, { alert: true }], ['grunt', 152, 296, { alert: true }], ['warden', 156, 312], ['probe', 140, 318], ['probe', 150, 290], ['grunt', 135, 318]]);
  D.combatMusic(true);
  let tS = 0;
  await D.until((dt) => (tS += dt) > 7 || D.g.player.hp < 55);
  await D.pipSaves();
  await D.cleared([...s2, ...s1.filter((e) => e.kind !== 'turret')]);
  D.combatMusic(false);
  D.checkpoint(170, 322, R(40));
  D.say([
    ['kael', 'You were hiding that from me the whole time.'],
    ['pip', '*guilty chirp*'],
    ['kael', 'Thanks, kid.'],
    ['holt', 'Kael, something just lit up every sensor in the Reach. What was that?'],
    ['kael', 'Trouble. Kreel knows exactly where we are now.'],
  ]);
  await D.reach(198, 370, 20);
  D.objective('Break through the Foundry checkpoint', true);
  const s3 = D.spawn([['turret', 188, 410, { y: 'tower' }], ['warden', 200, 400, { alert: true }], ['warden', 210, 404, { alert: true }], ['grunt', 194, 396, { alert: true }], ['grunt', 214, 394, { alert: true }], ['grunt', 206, 410]]);
  D.combatMusic(true);
  await D.cleared(s3);
  D.combatMusic(false);
  D.objective('Go through the gate', true);
  await D.reach(205, 424, 8);
  D.complete('interlude');
}

// ---------------------------------------------------------------- Chapter II: The Foundry
export const FOUNDRY = {
  id: 'foundry',
  chapter: 'Chapter II — The Foundry',
  sky: 'dusk', skyRot: 0.6, exposure: 0.85, bgI: 0.55,
  sun: { az: 300, el: 9, color: 0xff9a5c, intensity: 2.6 },
  fog: { color: 0x6e4234, density: 0.006 },
  palette: { sand: 0xb98060, rockA: 0x8f4a32, rockB: 0xc28a68, rockC: 0x5a2c1e },
  path: [[0, -250], [0, -160], [0, -96], [0, 0], [0, 70]],
  basins: [{ x: 0, z: 0, r: 88 }, { x: 0, z: 102, r: 13 }],
  width: 11, wallH: 42,
  bounds: { x0: -200, x1: 200, z0: -280, z1: 170 },
  arena: { x: 0, z: 10, r: 66 },
  start: { x: 0, z: -225, yaw: 0 },
  props: [
    ['Wall', -9, -96, 0], ['Wall', 9, -96, 0], ['Tower', -16, -100, 0], ['Tower', 16, -100, 0],
    ['Lamp', -4, -104, 0], ['Lamp', 4, -104, 0], ['Barricade', 0, -120, 0], ['Crate', -5, -140, 0.3], ['CrateLong', 6, -160, R(80)],
    ['Rock0', -8, -190, 0.4, 1.6], ['Rock2', 7, -175, 2, 1.4],
    // compound
    ['Bunker', -55, -40, R(30)], ['Bunker', 58, -38, R(-30)], ['Bunker', 62, 52, R(-150)], ['Bunker', -60, 48, R(150)],
    ['Tower', -40, 10, 0], ['Tower', 44, -6, 0], ['Tower', 10, 72, 0],
    ['CrateLong', -20, -30, R(10)], ['CrateLong', 24, -26, R(-20)], ['Crate', -8, -12, 0.2], ['Crate', 12, 6, 0.7], ['Crate', 13.2, 7.4, 0.1],
    ['Barricade', -28, 20, R(70)], ['Barricade', 30, 34, R(-60)], ['Barricade', 0, -50, 0], ['Barrel', -12, 30, 0], ['Barrel', -11, 31, 0],
    ['Barrel', -36, -20, 0], ['Barrel', -35, -18.8, 0], ['Barrel', 40, 12, 0], ['Barrel', 6, -108, 0], ['Barrel', -7, -86, 0], ['Barrel', 20, 40, 0],
    ['CrateLong', 26, 58, R(40)], ['Crate', -30, 62, 0.4], ['Lamp', -20, -60, 0], ['Lamp', 20, -60, 0], ['Lamp', -50, 0, 0], ['Lamp', 50, 10, 0],
    ['Lamp', -30, 70, 0], ['Lamp', 34, 72, 0], ['Antenna', 70, 0, 0], ['Antenna', -72, 8, 0],
    ['Door', 0, 86, 0, 2.2],
  ],
  generators: [[-46, -12], [50, 18], [-14, 50]],
};

export async function foundryScript(D) {
  D.chapter(FOUNDRY.chapter);
  D.checkpoint(0, -225, 0);
  if (new URLSearchParams(location.search).get('boss')) return bossFight(D);
  D.objective('Breach the Foundry gate');
  D.music('explore');
  await D.wait(1);
  D.say([['kael', 'Holt. Tell me he was lying.'], ['holt', 'Kael, I... the council sealed the contract. I am finding out what they agreed to.'], ['kael', 'Find out faster.'], ['holt', "Three generators feed the Foundry. Knock them out and Kreel's hangar opens."]]);
  await D.reach(0, -150, 16);
  const g0 = D.spawn([['turret', -16, -100, { y: 'tower' }], ['turret', 16, -100, { y: 'tower' }], ['grunt', -4, -112, { alert: true }], ['grunt', 5, -116, { alert: true }], ['warden', 0, -88], ['grunt', -6, -80]]);
  D.combatMusic(true);
  await D.cleared(g0);
  D.combatMusic(false);
  D.checkpoint(0, -100, 0);
  D.objective('Destroy the power generators (0/3)', true);
  const gens = D.generators();
  const guards = D.spawn([
    ['grunt', -40, -24], ['grunt', -52, -4], ['turret', -40, 10, { y: 'tower' }],
    ['grunt', 44, 8], ['warden', 56, 26], ['turret', 44, -6, { y: 'tower' }],
    ['grunt', -20, 44], ['grunt', -6, 58], ['probe', -14, 40], ['turret', 10, 72, { y: 'tower' }],
    ['grunt', 0, -30], ['grunt', 10, -20],
  ]);
  D.combatMusic(true);
  let down = 0;
  const lines = [
    [['kreel', 'Hunter. You walk into my house carrying the one thing I want. How generous.'], ['kael', 'Come take it.']],
    [['kael', 'Two down.'], ['kreel', 'Your Concord paid me in peace terms. You are the only one still fighting, Ironclad.']],
  ];
  while (down < 3) {
    await D.until(() => gens.filter((g) => !g.alive).length > down);
    down = gens.filter((g) => !g.alive).length;
    D.objective(`Destroy the power generators (${down}/3)`, true);
    if (down < 3) {
      D.say(lines[down - 1]);
      D.spawn([['grunt', -50, -36, { alert: true }], ['grunt', 54, -34, { alert: true }]]);
    }
  }
  D.checkpoint(0, -40, 0);
  D.combatMusic(false);
  await D.wait(1.5);
  D.objective('Survive', true);
  for (const e of guards) if (e.alive && e.alert) e.alert();
  return bossFight(D);
}

async function bossFight(D) {
  D.checkpoint(0, -40, 0);
  D.g.player.spawn(new THREE.Vector3(0, 0, -30), 0);
  await D.bossIntro();
  await D.say([
    ['kreel', 'Meet the Ravager. Hand over the Lumen and I let you crawl home.'],
    ['kael', 'Pip. You ready?'],
    ['pip', '*fierce chirp*'],
    ['holt', 'Blasters won\'t get through that shield. Get Pip close — his pulse can crack it!'],
  ], false);
  D.objective('Get close and use Pip\'s pulse (F) to break the shield', true);
  await D.bossDead();
  D.combatMusic(false);
  D.objective('');
  await D.wait(3.5);
  await D.snatch();
  D.complete('taken');
}

import { ORBIT, orbitScript } from './space.js';
export const LEVELS = { dusthaven: [DUSTHAVEN, dusthavenScript], foundry: [FOUNDRY, foundryScript], orbit: [ORBIT, orbitScript] };

export const SPEAKERS = { kael: 'Kael', holt: 'Marshal Holt', kreel: 'Overseer Kreel', pip: 'Pip', maro: 'Old Maro', sarge: 'Legion Sergeant' };
