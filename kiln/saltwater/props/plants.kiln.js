// Shrubs and seagrape (with far versions): lumpy leaf clumps on twisted grey trunks. Far lighter than before.
use('../sw.lib.js');
use('props.lib.js');
const SHRUB = [[0, 0.45, 0, 0.55], [0.35, 0.38, 0.2, 0.42], [-0.3, 0.4, 0.25, 0.4], [0.1, 0.36, -0.35, 0.42], [-0.25, 0.6, -0.15, 0.36]];
const shrub = (lod) => group(
  ...SHRUB.slice(0, lod ? 2 : 5).map(([x, y, z, r], i) => swClump(r * (lod ? 1.25 : 0.8), 3 + i, i % 2 ? 'leaf3' : 'leaf').at(x, y, z)),
  ...(lod ? [] : SHRUB.map(([x, y, z, r], i) => swLeaves([x, y, z], r * 0.85, 60, 0.15, 7 + i, i % 2 ? 'leaf2' : 'leaf'))),
);
swPlace(shrub(false), 'shrub', 0);
swPlace(shrub(true), 'shrub_lod', 2.5);
const seagrape = (lod) => {
  const p = [];
  const trunks = [[0.8, 0.3, 2.2, 0.5], [-0.9, 0.5, 2.4, -0.4], [0.2, -1.0, 2.6, 0.2], [-0.3, 0.9, 2.0, 0.9]];
  for (const [dx, dz, h, tw] of trunks.slice(0, lod ? 2 : 4)) p.push(swRod([[0, 0, 0], [dx * 0.3, h * 0.35, dz * 0.3 + tw * 0.2], [dx * 0.7, h * 0.7, dz * 0.7 - tw * 0.2], [dx, h, dz]], 0.09, { rseg: lod ? 4 : 6 }).mat(...sw('bark2', '#8a8070')));
  const clumps = [[0, 3.4, 0, 1.6], [1.3, 3.0, 0.5, 1.2], [-1.4, 3.1, -0.3, 1.25], [0.4, 2.7, -1.3, 1.1], [-0.4, 2.6, 1.2, 1.1], [1.6, 2.2, -0.8, 0.9], [-1.7, 2.2, 1.0, 0.9], [0.1, 4.2, 0.3, 0.9]];
  clumps.slice(0, lod ? 4 : 8).forEach(([x, y, z, r], i) => {
    p.push(swClump(r * (lod ? 1.2 : 0.72), 11 + i, ['leaf3', 'leaf', 'leaf3'][i % 3]).at(x, y, z));
    // seagrape: big round leathery leaves all over the outside
    if (!lod) p.push(swLeaves([x, y, z], r * 0.8, 80, 0.3, 21 + i, ['leaf', 'leaf2', 'leaf'][i % 3], { round: true, down: true }));
  });
  return group(...p);
};
swPlace(seagrape(false), 'seagrape', 7);
swPlace(seagrape(true), 'seagrape_lod', 14);
swPropsScene({ shrub: { ...SW_PLACED.shrub, ao: false }, shrub_lod: { ...SW_PLACED.shrub_lod, ao: false }, seagrape: { ...SW_PLACED.seagrape, ao: false }, seagrape_lod: { ...SW_PLACED.seagrape_lod, ao: false } });
