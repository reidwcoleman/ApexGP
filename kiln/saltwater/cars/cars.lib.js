// Every Saltwater car as a few proportions. swProfile turns them into swCar's curves; swBuildCar builds the car
// (body, glass, wheel), its far version settings and the game metadata. Scenes: use('../sw.lib.js'); use('cars.lib.js'); swBuildCar('coupe');
function swProfile(P) {
  const ws0 = P.ws[0], ws1 = P.ws[1], bl0 = P.bl0, bl1 = P.bl1;
  const nose = P.nose, hood = P.hood, Ht = P.H, deck = P.deck ?? Ht - 0.2, tail = P.tail ?? deck - 0.03;
  const longRoof = bl1 > 0.93;
  const top = [[0, nose - 0.06], [0.012, nose], [ws0 * 0.5, nose + (hood - nose) * 0.7], [ws0, hood], [ws1, Ht - 0.012], [(ws1 + bl0) / 2, Ht], [bl0, Ht - 0.02]];
  if (longRoof) top.push([bl1, tail + 0.02], [1, tail - 0.04]);
  else top.push([bl1, deck], [Math.min(0.97, (bl1 + 0.985) / 2), deck - 0.012], [0.988, tail], [1, tail - 0.05]);
  const beltF = P.beltF ?? hood - 0.035, beltR = P.beltR ?? (longRoof ? beltF + 0.06 : deck - 0.035);
  const belt = [[0, nose - 0.09], [0.035, nose - 0.03], [ws0, beltF], [Math.min(bl1, 0.9), beltR], [0.975, Math.min(beltR, tail - 0.03)], [1, tail - 0.1]];
  const pB = P.pillarB ?? (ws1 + bl0) / 2 + 0.01;
  const archU = (z) => (P.fo + P.wb / 2 - z) / P.L;
  const rearArchFront = archU(-P.wb / 2 + P.wr + 0.08);
  const doors = P.doors === 2 ? [ws0 + 0.006, Math.min(rearArchFront - 0.012, pB + 0.11)] : [ws0 + 0.006, pB - 0.007, pB + 0.007, rearArchFront - 0.012];
  const pillars = P.doors === 2 ? [] : [[pB - 0.011, pB + 0.011]];
  if (P.dPillar) pillars.push(P.dPillar);
  if (P.panel) pillars.push(P.panel);
  return {
    L: P.L, W: P.W, wb: P.wb, wr: P.wr, tw: P.tw ?? 0.23, fo: P.fo, ride: P.ride ?? 0.16, color: P.color,
    top, belt, hw: P.hw ?? [[0, 0.84], [0.05, 0.94], [0.14, 0.99], [0.5, 1], [0.86, 0.99], [0.96, 0.94], [1, 0.86]],
    gw: P.gw ?? [[ws0, 0.9], [ws1, 0.8], [bl0, 0.8], [bl1, longRoof ? 0.84 : 0.9]],
    ws: P.ws, bl: [bl0, bl1], pillars, doors, handles: P.doors === 2 ? [ws1 + 0.06] : [ws1 + 0.05, pB + 0.06], hoodLine: P.hoodLine ?? 0.05,
    cPillar: P.cPillar ?? (longRoof ? 0.02 : 0.035), aPillar: 0.012, longRoof,
    lights: { head: { u: [0.012, 0.042], f: [0.64, 0.84] }, tail: { u: [0.958, 0.988], f: [0.64, 0.88] } },
    face: { head: P.head ?? { f: [0.58, 0.8], w: P.W * 0.2, inner: { key: 'lighto', w: 0.22 } }, tail: P.tailLamp ?? { f: [0.6, 0.86], w: P.W * 0.22, inner: { key: 'lightrev', w: 0.25 } }, lowerF: 0.26, lowerR: 0.24, garnish: 0.74 },
    grilleBox: P.grille === false ? null : { w: P.W * (P.grilleW ?? 0.38), h: P.grilleH ?? 0.14, y: (P.ride ?? 0.16) + (nose - (P.ride ?? 0.16)) * 0.62, bars: P.bars ?? 3, chrome: P.chromeGrille },
    plateF: 0.24, crown: P.crown ?? 0.05, tuck: P.tuck, swell: P.swell, shoulder: P.shoulder,
    ...P.extra,
  };
}

const SW_CARS = {
  sedan:   { L: 4.78, W: 1.86, H: 1.44, wb: 2.8, wr: 0.335, fo: 0.98, nose: 0.74, hood: 0.93, ws: [0.3, 0.43], bl0: 0.67, bl1: 0.835, deck: 1.02, tail: 0.98, color: '#29425c', wheel: { spokes: 5 } },
  taxi:    { L: 4.78, W: 1.86, H: 1.44, wb: 2.8, wr: 0.335, fo: 0.98, nose: 0.74, hood: 0.95, ws: [0.305, 0.42], bl0: 0.685, bl1: 0.815, deck: 1.0, tail: 0.96, color: '#f6c20f', wheel: { spokes: 6, open: 0.4 }, extra: { taxiSign: true } },
  police:  { L: 4.8, W: 1.88, H: 1.44, wb: 2.8, wr: 0.335, fo: 0.99, nose: 0.75, hood: 0.96, ws: [0.305, 0.42], bl0: 0.685, bl1: 0.815, deck: 1.0, tail: 0.96, color: '#101214', wheel: { spokes: 6, open: 0.4 }, extra: { lightbar: true, pushBar: true, twoTone: { u: [0.3, 0.72], f: 0.12 }, color2: '#eeeeea' } },
  coupe:   { L: 4.6, W: 1.96, H: 1.33, wb: 2.7, wr: 0.345, fo: 0.95, nose: 0.68, hood: 0.9, ws: [0.33, 0.47], bl0: 0.63, bl1: 0.83, deck: 0.94, tail: 0.92, doors: 2, color: '#d8262f', wheel: { spokes: 10, open: 0.5 }, extra: { spoiler: 'lip' } },
  suv:     { L: 4.9, W: 2.03, H: 1.8, wb: 2.86, wr: 0.37, fo: 0.94, ride: 0.27, nose: 1.0, hood: 1.13, ws: [0.26, 0.37], bl0: 0.93, bl1: 0.985, tail: 1.2, beltF: 1.18, beltR: 1.24, dPillar: [0.8, 0.86], color: '#2f3236', wheel: { spokes: 6 }, extra: { roofRails: true, spoiler: 'lip', spoilerU: 0.94 } },
  pickup:  { L: 5.45, W: 2.07, H: 1.9, wb: 3.4, wr: 0.38, fo: 0.95, ride: 0.3, nose: 1.08, hood: 1.2, ws: [0.22, 0.31], bl0: 0.49, bl1: 0.515, deck: 1.24, tail: 1.24, beltF: 1.24, beltR: 1.26, color: '#b3261e', bars: 4, grilleH: 0.24, chromeGrille: true, wheel: { spokes: 6, open: 0.45 }, extra: { bed: [0.53, 0.975], longRoof: true } },
  compact: { L: 4.08, W: 1.84, H: 1.52, wb: 2.55, wr: 0.315, fo: 0.78, nose: 0.76, hood: 0.96, ws: [0.2, 0.34], bl0: 0.88, bl1: 0.975, tail: 1.02, color: '#7fc8c4', wheel: { spokes: 8, open: 0.45 } },
  hatch:   { L: 4.3, W: 1.88, H: 1.46, wb: 2.63, wr: 0.33, fo: 0.86, nose: 0.72, hood: 0.94, ws: [0.25, 0.39], bl0: 0.85, bl1: 0.97, tail: 1.0, color: '#d8262f', wheel: { spokes: 5, open: 0.55 }, extra: { spoiler: 'lip', spoilerU: 0.87 } },
  wagon:   { L: 4.9, W: 1.93, H: 1.5, wb: 2.85, wr: 0.335, fo: 0.97, nose: 0.74, hood: 0.95, ws: [0.3, 0.42], bl0: 0.94, bl1: 0.99, tail: 1.02, dPillar: [0.8, 0.84], color: '#24452f', wheel: { spokes: 5 }, extra: { roofRails: true } },
  van:     { L: 5.35, W: 2.1, H: 2.35, wb: 3.3, wr: 0.36, fo: 0.9, ride: 0.28, nose: 1.02, hood: 1.18, ws: [0.1, 0.2], bl0: 0.985, bl1: 0.995, tail: 2.2, beltF: 1.24, beltR: 1.26, panel: [0.36, 0.99], doors: 2, color: '#f2f2f2', grilleH: 0.18, wheel: { spokes: 6, open: 0.35 }, extra: { exhausts: [-0.6] } },
  muscle:  { L: 5.0, W: 2.05, H: 1.33, wb: 2.9, wr: 0.36, fo: 0.98, nose: 0.8, hood: 0.99, ws: [0.38, 0.5], bl0: 0.65, bl1: 0.8, deck: 1.01, tail: 0.99, doors: 2, color: '#f26a1b', grilleW: 0.62, grilleH: 0.2, bars: 5, head: { f: [0.6, 0.86], w: 0.2 }, wheel: { spokes: 5, open: 0.58 }, extra: { exhausts: [0.55, -0.55], spoiler: 'lip' } },
  drift:   { L: 4.45, W: 1.84, H: 1.28, wb: 2.55, wr: 0.335, fo: 0.95, ride: 0.12, nose: 0.62, hood: 0.86, ws: [0.35, 0.49], bl0: 0.64, bl1: 0.82, deck: 0.93, tail: 0.92, doors: 2, color: '#f2f2f2', wheel: { spokes: 6, open: 0.6 }, extra: { spoiler: 'wing' } },
  limo:    { L: 6.95, W: 1.97, H: 1.48, wb: 4.95, wr: 0.345, fo: 0.97, nose: 0.76, hood: 0.97, ws: [0.22, 0.31], bl0: 0.78, bl1: 0.87, deck: 1.02, tail: 0.98, pillarB: 0.4, dPillar: [0.62, 0.66], color: '#0d0d0f', chromeGrille: true, bars: 6, wheel: { spokes: 7, open: 0.5 }, extra: { chromeTrim: true } },
  jeep:    { L: 4.45, W: 2.04, H: 1.95, wb: 2.6, wr: 0.42, fo: 0.82, ride: 0.42, nose: 1.18, hood: 1.24, ws: [0.25, 0.3], bl0: 0.965, bl1: 0.985, tail: 1.6, beltF: 1.28, beltR: 1.3, crown: 0.03, tuck: 0.0, color: '#4d5a3c', grilleW: 0.5, grilleH: 0.3, bars: 6, hw: [[0, 0.92], [0.04, 0.98], [0.5, 1], [0.97, 0.98], [1, 0.95]], gw: [[0.25, 0.96], [0.3, 0.94], [0.96, 0.94]], wheel: { spokes: 8, open: 0.35 }, extra: { spare: true, blackRoof: true } },
  rally:   { L: 4.32, W: 1.95, H: 1.46, wb: 2.62, wr: 0.34, fo: 0.85, nose: 0.7, hood: 0.93, ws: [0.26, 0.4], bl0: 0.85, bl1: 0.97, tail: 1.0, color: '#1c3f94', wheel: { spokes: 6, open: 0.55, rimMat: 'paint2' }, extra: { spoiler: 'wing', spoilerU: 0.9 } },
  gt:      { L: 4.55, W: 1.93, H: 1.27, wb: 2.6, wr: 0.345, fo: 0.96, ride: 0.12, nose: 0.62, hood: 0.86, ws: [0.34, 0.48], bl0: 0.62, bl1: 0.86, deck: 0.94, tail: 0.92, doors: 2, color: '#f2f2f2', wheel: { spokes: 10, open: 0.45 }, extra: { spoiler: 'wing' } },
  classic: { L: 4.75, W: 1.99, H: 1.3, wb: 2.8, wr: 0.35, fo: 0.98, nose: 0.78, hood: 0.96, ws: [0.4, 0.5], bl0: 0.62, bl1: 0.76, deck: 0.98, tail: 0.97, doors: 2, color: '#2d5e3a', chromeGrille: true, grilleW: 0.55, grilleH: 0.17, bars: 4, head: { f: [0.58, 0.86], w: 0.22, round: 0.5 }, wheel: { spokes: 12, open: 0.35, rimMat: 'chrome' }, extra: { chrome: true } },
  ta:      { L: 4.62, W: 2.09, H: 1.22, wb: 2.66, wr: 0.35, fo: 0.98, ride: 0.11, nose: 0.6, hood: 0.84, ws: [0.36, 0.5], bl0: 0.62, bl1: 0.85, deck: 0.92, tail: 0.9, doors: 2, color: '#00b3a4', grilleH: 0.1, wheel: { spokes: 5, open: 0.62 }, extra: { spoiler: 'wing' } },
  sports:  { L: 4.52, W: 2.05, H: 1.18, wb: 2.65, wr: 0.35, fo: 1.0, ride: 0.1, nose: 0.56, hood: 0.82, ws: [0.34, 0.5], bl0: 0.6, bl1: 0.88, deck: 0.91, tail: 0.89, doors: 2, color: '#ff2d55', grilleH: 0.09, wheel: { spokes: 5, open: 0.65 }, extra: { spoiler: 'lip', twoSeat: true } },
  stiletto:{ L: 4.65, W: 2.14, H: 1.14, wb: 2.7, wr: 0.358, fo: 0.98, ride: 0.1, nose: 0.52, hood: 0.78, ws: [0.22, 0.42], bl0: 0.53, bl1: 0.64, deck: 0.98, tail: 0.92, doors: 2, color: '#1f8fff', grille: false, head: { f: [0.62, 0.78], w: 0.34, round: 0.2 }, wheel: { spokes: 10, open: 0.55, caliper: 'caliper' }, extra: { spoiler: 'wing', twoSeat: true, blackRoof: true, exhausts: [0.12, -0.12] } },
  tarpon:  { L: 4.75, W: 2.08, H: 1.24, wb: 2.78, wr: 0.355, fo: 0.98, ride: 0.11, nose: 0.6, hood: 0.84, ws: [0.36, 0.5], bl0: 0.62, bl1: 0.86, deck: 0.95, tail: 0.93, doors: 2, color: '#a50f1a', grilleW: 0.45, grilleH: 0.12, wheel: { spokes: 5, open: 0.6, caliper: 'caliper' }, extra: { spoiler: 'lip', twoSeat: true, exhausts: [0.5, 0.42, -0.42, -0.5] } },
  vortex:  { L: 4.8, W: 2.18, H: 1.08, wb: 2.76, wr: 0.36, fo: 1.0, ride: 0.09, nose: 0.48, hood: 0.74, ws: [0.24, 0.42], bl0: 0.53, bl1: 0.64, deck: 0.95, tail: 0.9, doors: 2, color: '#f2b705', grille: false, head: { f: [0.64, 0.78], w: 0.36, round: 0.15 }, wheel: { spokes: 7, open: 0.6, caliper: 'caliper' }, extra: { spoiler: 'wing', twoSeat: true, blackRoof: true, exhausts: [0] } },
  roadster:{ L: 4.58, W: 2.0, H: 1.12, wb: 2.825, wr: 0.36, fo: 0.88, ride: 0.1, nose: 0.5, hood: 0.76, ws: [0.27, 0.44], bl0: 0.6, bl1: 0.72, deck: 0.92, tail: 0.9, doors: 2, color: '#eef0f0', grille: false, head: { f: [0.66, 0.8], w: 0.4, round: 0.1 }, tailLamp: { f: [0.66, 0.8], w: 0.8, edge: 0.06 }, wheel: { spokes: 10, open: 0.55, caliper: 'caliper' }, extra: { spoiler: 'wing', twoSeat: true, blackRoof: true, exhausts: [0.55, 0.2, -0.2, -0.55] } },
  // 2026-12-11: ten more
  mako:    { L: 4.72, W: 2.16, H: 1.15, wb: 2.74, wr: 0.36, fo: 1.0, ride: 0.09, nose: 0.53, hood: 0.815, ws: [0.235, 0.42], bl0: 0.54, bl1: 0.72, deck: 0.94, tail: 0.92, doors: 2, color: '#0e7c86', grille: false, head: { f: [0.66, 0.8], w: 0.42, round: 0.1 }, tailLamp: { f: [0.7, 0.8], w: 0.8, edge: 0.06 }, wheel: { spokes: 9, open: 0.6, caliper: 'caliper' }, extra: { twoSeat: true, blackRoof: true, exhausts: [0.16, 0, -0.16] } },
  barracuda:{ L: 4.95, W: 2.2, H: 1.13, wb: 2.95, wr: 0.355, fo: 1.05, ride: 0.07, nose: 0.5, hood: 0.81, ws: [0.28, 0.43], bl0: 0.52, bl1: 0.7, deck: 0.9, tail: 0.87, doors: 2, color: '#e8e6e1', grille: false, head: { f: [0.6, 0.78], w: 0.4, round: 0.1 }, wheel: { spokes: 12, open: 0.62, rimMat: 'blackgloss' }, extra: { spoiler: 'wing', wingH: 0.26, spoilerU: 0.97, twoSeat: true, blackRoof: true, exhausts: [0.3, -0.3] } },
  lowrider:{ L: 5.5, W: 2.06, H: 1.36, wb: 3.05, wr: 0.34, fo: 1.0, ride: 0.11, nose: 0.78, hood: 0.94, ws: [0.33, 0.43], bl0: 0.61, bl1: 0.73, deck: 0.97, tail: 0.95, doors: 2, color: '#6a1b9a', chromeGrille: true, grilleW: 0.6, grilleH: 0.17, bars: 5, head: { f: [0.6, 0.88], w: 0.4, round: 0.5 }, tailLamp: { f: [0.62, 0.84], w: 0.5 }, wheel: { spokes: 24, open: 0.3, rimMat: 'chrome' }, extra: { chrome: true, twoTone: { u: [0.02, 0.98], f: 0.1 }, color2: '#f2e6c8' } },
  sovereign:{ L: 5.6, W: 2.08, H: 1.52, wb: 3.3, wr: 0.385, fo: 0.92, nose: 0.9, hood: 1.06, ws: [0.33, 0.43], bl0: 0.64, bl1: 0.82, deck: 1.06, tail: 1.02, doors: 2, color: '#0f1a2e', chromeGrille: true, grilleW: 0.36, grilleH: 0.36, bars: 9, head: { f: [0.6, 0.76], w: 0.34, round: 0.15 }, wheel: { spokes: 7, open: 0.4, rimMat: 'chrome' }, extra: { chromeTrim: true, blackRoof: true } },
  minnow:  { L: 3.3, W: 1.62, H: 1.58, wb: 2.05, wr: 0.29, fo: 0.6, nose: 0.74, hood: 0.94, ws: [0.14, 0.33], bl0: 0.9, bl1: 0.98, tail: 1.04, doors: 2, color: '#ffd23f', grilleW: 0.3, grilleH: 0.08, bars: 2, head: { f: [0.56, 0.84], w: 0.26, round: 0.5 }, wheel: { spokes: 8, open: 0.4, rimMat: 'paint2' }, extra: { blackRoof: true } },
  fortress:{ L: 4.85, W: 2.06, H: 2.0, wb: 2.9, wr: 0.42, fo: 0.82, ride: 0.32, nose: 1.14, hood: 1.24, ws: [0.28, 0.335], bl0: 0.965, bl1: 0.985, tail: 1.5, beltF: 1.27, beltR: 1.29, crown: 0.03, tuck: 0.0, dPillar: [0.78, 0.83], color: '#111214', grilleW: 0.5, grilleH: 0.24, bars: 4, head: { f: [0.62, 0.82], w: 0.24, round: 0.5 }, hw: [[0, 0.93], [0.04, 0.985], [0.5, 1], [0.97, 0.985], [1, 0.95]], gw: [[0.28, 0.95], [0.335, 0.92], [0.96, 0.92]], wheel: { spokes: 10, open: 0.45, rimMat: 'blackgloss' }, extra: { boxy: 0.85, roofRails: true, spare: true } },
  monster: { L: 5.3, W: 2.3, H: 2.75, wb: 3.35, wr: 0.82, fo: 0.95, ride: 1.02, tw: 0.55, nose: 1.84, hood: 1.98, ws: [0.24, 0.34], bl0: 0.52, bl1: 0.545, deck: 2.02, tail: 2.02, beltF: 2.02, beltR: 2.04, color: '#39d353', bars: 4, grilleH: 0.26, wheel: { spokes: 6, open: 0.45, rim: 0.48 }, extra: { bed: [0.56, 0.97], longRoof: true, exhausts: [0.5, -0.5], archGap: 0.1 } },
  hopper:  { L: 4.9, W: 2.2, H: 2.0, wb: 3.05, wr: 0.5, fo: 0.85, ride: 0.52, tw: 0.34, nose: 1.2, hood: 1.32, ws: [0.26, 0.36], bl0: 0.54, bl1: 0.565, deck: 1.34, tail: 1.34, beltF: 1.35, beltR: 1.37, color: '#ff8a3d', bars: 3, grilleH: 0.2, wheel: { spokes: 8, open: 0.5, rim: 0.58, rimMat: 'blackgloss' }, extra: { bed: [0.58, 0.97], longRoof: true, blackRoof: true, archGap: 0.08, twoSeat: true, exhausts: [-0.5] } },
  medic:   { L: 5.6, W: 2.14, H: 2.5, wb: 3.45, wr: 0.37, fo: 0.92, ride: 0.28, nose: 1.04, hood: 1.2, ws: [0.1, 0.19], bl0: 0.985, bl1: 0.995, tail: 2.35, beltF: 1.26, beltR: 1.28, panel: [0.34, 0.99], doors: 2, color: '#f6f6f2', grilleH: 0.18, wheel: { spokes: 6, open: 0.35 }, extra: { lightbar: true, blackPillars: false, twoTone: { u: [0.02, 0.98], f: 0.1 }, color2: '#d8262f' } },
  bulwark: { L: 6.3, W: 2.5, H: 2.75, wb: 3.9, wr: 0.56, fo: 1.05, ride: 0.5, tw: 0.36, nose: 1.45, hood: 1.62, ws: [0.2, 0.27], bl0: 0.97, bl1: 0.985, tail: 2.4, beltF: 1.72, beltR: 1.76, crown: 0.04, tuck: 0.0, panel: [0.42, 0.97], doors: 2, color: '#23272b', grilleW: 0.44, grilleH: 0.26, bars: 5, hw: [[0, 0.9], [0.05, 0.97], [0.5, 1], [0.97, 0.99], [1, 0.96]], gw: [[0.2, 0.92], [0.27, 0.9], [0.97, 0.9]], wheel: { spokes: 8, open: 0.3, rim: 0.56, rimMat: 'blackgloss' }, extra: { boxy: 0.9, blackPillars: false, lightbar: true, pushBar: true, exhausts: [-0.8] } },
};

function swBuildCar(type, over = {}) {
  const P = { ...SW_CARS[type], ...over };
  const spec = swProfile(P);
  spec.wheel = P.wheel ?? {};
  const car = swCar2(type, spec);
  scene({ meta: { kit: 'cars', objects: {
    [type]: { car: car.meta, ao: { size: 512, maxDist: 0.9 }, lod: { ratio: 0.26, ao: false } },
    [type + '_glass']: { ao: false, lod: { ratio: 0.3, ao: false } },
    [type + '_wheel']: { ao: false, lod: { ratio: 0.36, ao: false } },
  } } });
  return car;
}
