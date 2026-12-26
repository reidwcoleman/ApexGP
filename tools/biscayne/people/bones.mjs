// The 55 bones we keep, parents before children. (Thighs hang on Pelvis and clavicles on Spine2, the spine on Bip01 here, unlike in the FBX: that way no bone changes its offset.) The face rig folds into Head (the face moves by sculpted shapes instead).
const F = ['0', '01', '02', '1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42'];
export const BONES = ['Bip01', 'Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LEye', 'REye', ...['L', 'R'].flatMap((s) => ['Thigh', 'Calf', 'Foot', 'Toe0'].map((b) => `${s}_${b}`)), ...['L', 'R'].flatMap((s) => ['Clavicle', 'UpperArm', 'Forearm', 'Hand'].map((b) => `${s}_${b}`)), ...['L', 'R'].flatMap((s) => F.map((f) => `${s}_Finger${f}`))];
export const IX = Object.fromEntries(BONES.map((b, i) => [b, i]));
export const short = (n) => n.replace(/^Bip01_/, '');
export const PARENT = BONES.map((b) => { const s = b.slice(0, 2); if (b === 'Bip01') return -1; const p = { Pelvis: 'Bip01', Spine: 'Bip01', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck', LEye: 'Head', REye: 'Head' }[b] ?? { Thigh: 'Pelvis', Calf: s + 'Thigh', Foot: s + 'Calf', Toe0: s + 'Foot', Clavicle: 'Spine2', UpperArm: s + 'Clavicle', Forearm: s + 'UpperArm', Hand: s + 'Forearm' }[b.slice(2)] ?? (/Finger\d$/.test(b) ? s + 'Hand' : b.slice(0, -1).replace(/Finger(\d)\d?$/, 'Finger$1')); return IX[p]; });
// (Finger12's parent is Finger11, Finger11's is Finger1)
for (const [i, b] of BONES.entries()) { const m = b.match(/^(.)_Finger(\d)([12])$/); if (m) PARENT[i] = IX[`${m[1]}_Finger${m[2]}${m[3] === '2' ? '1' : ''}`]; }
