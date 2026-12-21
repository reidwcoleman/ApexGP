// Kickplate's guns: made-up designs, built along +Z (muzzle forward), Y up, the grip at the origin. Metres.
// Parts named *_mag, *_bolt, *_pump move in the game. export: kiln export guns.kiln.js -o ... --raw
scene({ env: 'studio' })
const steel = mat('steel', { color: '#3a3d40', roughness: 0.42 }), dark = mat('plastic-matte', { color: '#1d1f21' }), grip = mat('rubber', { color: '#17181a' })
const tan = mat('plastic-matte', { color: '#7b6a50' }), wood = mat('walnut', { color: '#6b4327' }), brass = mat('brass'), lens = mat('tinted-glass', { color: '#29404a' })
const rail = (len, y, z, n = Math.round(len / 0.01)) => group(box([0.021, 0.006, len], { mat: dark, r: 0.001 }).at(0, y, z), box([0.021, 0.004, 0.0052], { mat: dark, r: 0.0006 }).at(0, y + 0.0045, z - len / 2 + 0.005).array(n, [0, 0, len / n]))
const barrel = (r, len, z, y = 0.062) => cyl(r, len, { mat: steel, r: 0.0008 }).rot(90, 0, 0).at(0, y, z + len / 2)
const brake = (r, z, y = 0.062) => group(cyl(r, 0.05, { mat: steel, r: 0.001 }).rot(90, 0, 0).at(0, y, z).sub(box([0.06, 0.006, 0.008]).at(0, y, z - 0.008), box([0.06, 0.006, 0.008]).at(0, y, z + 0.008), cyl(r * 0.5, 0.06).rot(90, 0, 0).at(0, y, z)))
const handle = (m = grip) => extrude(shapes.smooth([[-0.016, 0.022], [0.02, 0.022], [0.012, -0.03], [0.002, -0.088], [-0.04, -0.082], [-0.028, -0.03]], 40), 0.028, { bevel: 0.006, mat: m }).rot(0, -90, 0)
const guard = () => tube([[0, 0.02, 0.018], [0, -0.012, 0.022], [0, -0.018, 0.05], [0, 0.002, 0.068], [0, 0.024, 0.07]], 0.0032, { mat: steel, rseg: 8 })
const trigger = () => tube([[0, 0.024, 0.038], [0, 0.008, 0.042], [0, -0.006, 0.037]], 0.003, { mat: steel, rseg: 8 })
const sight = (y, z) => group(
  extrude({ outer: shapes.rrect(0.046, 0.044, 0.01), holes: [shapes.rrect(0.036, 0.033, 0.007)] }, 0.034, { bevel: 0.0015, mat: dark }).at(0, y + 0.03, z), box([0.032, 0.014, 0.05], { mat: dark, r: 0.002 }).at(0, y + 0.005, z),
  cyl(0.006, 0.012, { mat: steel }).rot(0, 0, 90).at(0.026, y + 0.012, z), box([0.035, 0.032, 0.0015], { mat: lens, r: 0 }).at(0, y + 0.03, z - 0.012))

// ---- Corrie 5: a slab-sided carbine with a skeleton stock and a long vented fore-end
const carbine = group(
  extrude([[-0.075, 0.03], [0.17, 0.03], [0.17, 0.088], [-0.095, 0.088], [-0.095, 0.05]], 0.034, { bevel: 0.003, mat: steel }).rot(0, -90, 0),
  extrude([[0.05, 0.034], [0.112, 0.034], [0.122, 0.006], [0.062, 0.006]], 0.03, { bevel: 0.0025, mat: steel }).rot(0, -90, 0),
  box([0.04, 0.046, 0.25], { mat: tan, r: 0.006 }).at(0, 0.062, 0.29).sub(...[0, 1, 2, 3, 4].map((k) => box([0.06, 0.013, 0.03], { r: 0.005 }).at(0, 0.064, 0.205 + k * 0.043))),
  barrel(0.0085, 0.37, 0.15), brake(0.0125, 0.525), rail(0.42, 0.09, 0.12),
  handle(), guard(), trigger(),
  tube([[0, 0.07, -0.09], [0, 0.07, -0.25]], 0.0125, { mat: steel }),
  extrude({ outer: [[-0.165, 0.09], [-0.285, 0.092], [-0.292, -0.028], [-0.262, -0.03], [-0.17, 0.044]], holes: [[[-0.19, 0.055], [-0.262, 0.052], [-0.265, 0.005]]] }, 0.03, { bevel: 0.004, mat: dark }).rot(0, -90, 0),
  box([0.034, 0.128, 0.012], { mat: grip, r: 0.004 }).at(0, 0.031, -0.297), box([0.0025, 0.016, 0.055], { mat: dark, r: 0.001 }).at(-0.0185, 0.07, 0.06), cyl(0.006, 0.004, { mat: steel }).rot(0, 0, 90).at(0.019, 0.045, -0.03),
  sight(0.095, 0.06),
).name('carbine')
extrude(shapes.smooth([[0.058, 0.02], [0.112, 0.02], [0.122, -0.06], [0.142, -0.13], [0.09, -0.145], [0.068, -0.065]], 40), 0.022, { bevel: 0.003, mat: dark }).rot(0, -90, 0).name('carbine_mag')
group(box([0.004, 0.012, 0.05], { mat: steel, r: 0.001 }).at(-0.0165, 0.07, 0.06), box([0.02, 0.008, 0.01], { mat: steel, r: 0.002 }).at(-0.024, 0.072, 0.03)).name('carbine_bolt')

// ---- Wasp 9: a tube receiver with the magazine in front of it and a wire stock
const X = 0.5
const smg = group(
  cyl(0.021, 0.3, { mat: steel, r: 0.002 }).rot(90, 0, 0).at(0, 0.062, 0.06), box([0.03, 0.03, 0.17], { mat: dark, r: 0.004 }).at(0, 0.032, 0.02), box([0.03, 0.042, 0.04], { mat: dark, r: 0.004 }).at(0, 0.02, 0.118),
  cyl(0.026, 0.12, { mat: dark, r: 0.003 }).rot(90, 0, 0).at(0, 0.062, 0.245).sub(...[0, 1, 2].map((k) => cyl(0.007, 0.08).rot(0, 0, 90).at(0, 0.062, 0.21 + k * 0.034)), ...[0, 1, 2].map((k) => cyl(0.007, 0.08).at(0, 0.062, 0.21 + k * 0.034))),
  barrel(0.0075, 0.14, 0.2), handle(), guard(), trigger(), rail(0.16, 0.085, 0.05), sight(0.09, 0.04),
  tube([[0.013, 0.05, -0.08], [0.013, 0.05, -0.27], [0.013, -0.05, -0.285], [-0.013, -0.05, -0.285], [-0.013, 0.05, -0.27], [-0.013, 0.05, -0.08]], 0.0042, { mat: steel, tension: 0.9 }), box([0.03, 0.1, 0.008], { mat: grip, r: 0.003 }).at(0, 0, -0.288),
).name('smg').at(X, 0, 0)
box([0.018, 0.17, 0.032], { mat: steel, r: 0.003 }).at(X, -0.07, 0.118).name('smg_mag')
cyl(0.005, 0.03, { mat: steel }).rot(0, 0, 90).at(X - 0.028, 0.068, 0.09).name('smg_bolt')

// ---- Harrow 12: a pump gun in worn walnut
const S = 1
const shotgun = group(
  extrude([[-0.08, 0.032], [0.13, 0.026], [0.13, 0.088], [-0.05, 0.088], [-0.085, 0.066]], 0.036, { bevel: 0.004, mat: steel }).rot(0, -90, 0),
  barrel(0.0115, 0.5, 0.12, 0.074), barrel(0.0125, 0.41, 0.12, 0.045), box([0.03, 0.05, 0.012], { mat: steel, r: 0.003 }).at(0, 0.06, 0.5), sphere(0.0028, { mat: brass, seg: 12 }).at(0, 0.0885, 0.606),
  guard(), trigger(), extrude(shapes.smooth([[-0.07, 0.07], [-0.03, 0.034], [-0.05, -0.012], [-0.1, 0.006], [-0.2, -0.018], [-0.33, -0.052], [-0.338, 0.058], [-0.2, 0.056]], 60), 0.036, { bevel: 0.01, mat: wood }).rot(0, -90, 0),
  box([0.036, 0.115, 0.012], { mat: grip, r: 0.004 }).at(0, 0.003, -0.342), box([0.002, 0.02, 0.06], { mat: dark, r: 0.0005 }).at(-0.0195, 0.07, 0.05),
  box([0.012, 0.045, 0.1], { mat: dark, r: 0.002 }).at(0.024, 0.055, 0.03), ...[0, 1, 2, 3].map((k) => group(cyl(0.0095, 0.05, { mat: mat('plastic', { color: '#7a2a22' }) }).at(0.037, 0.058, -0.006 + k * 0.024), cyl(0.0098, 0.014, { mat: brass }).at(0.037, 0.028, -0.006 + k * 0.024))),
).name('shotgun').at(S, 0, 0)
cyl(0.0235, 0.15, { mat: wood, r: 0.006 }).rot(90, 0, 0).at(S, 0.045, 0.32).sub(...[...Array(9)].map((_, k) => torus(0.0245, 0.0022).rot(90, 0, 0).at(S, 0.045, 0.262 + k * 0.0145))).name('shotgun_pump')

// ---- Lantern 7: a long rifle in a thumbhole stock, with a scope
const L = 1.5
const dmr = group(
  extrude({ outer: shapes.smooth([[-0.33, 0.07], [-0.14, 0.076], [-0.09, 0.05], [0.2, 0.05], [0.38, 0.052], [0.38, 0.026], [0.16, 0.016], [0.05, 0.02], [0.0, 0.016], [-0.02, -0.085], [-0.06, -0.08], [-0.075, -0.02], [-0.2, -0.03], [-0.335, -0.056]], 90), holes: [shapes.smooth([[-0.075, 0.03], [-0.12, 0.034], [-0.13, 0.006], [-0.085, 0.002]], 20)] }, 0.036, { bevel: 0.008, mat: tan }).rot(0, -90, 0),
  box([0.032, 0.04, 0.26], { mat: steel, r: 0.005 }).at(0, 0.074, 0.03), barrel(0.0105, 0.52, 0.15, 0.072), brake(0.014, 0.69, 0.072), box([0.036, 0.13, 0.014], { mat: grip, r: 0.005 }).at(0, 0.008, -0.338), guard(), trigger(), rail(0.2, 0.097, 0.03),
  cyl(0.0155, 0.24, { mat: dark, r: 0.002 }).rot(90, 0, 0).at(0, 0.135, 0.03), cyl(0.0245, 0.07, { mat: dark, r: 0.003 }).rot(90, 0, 0).at(0, 0.135, 0.17), cyl(0.0215, 0.06, { mat: dark, r: 0.003 }).rot(90, 0, 0).at(0, 0.135, -0.1), cyl(0.0205, 0.002, { mat: lens }).rot(90, 0, 0).at(0, 0.135, 0.2055), cyl(0.0175, 0.002, { mat: lens }).rot(90, 0, 0).at(0, 0.135, -0.1305),
  cyl(0.011, 0.02, { mat: dark }).at(0, 0.158, 0.03), cyl(0.011, 0.02, { mat: dark }).rot(0, 0, 90).at(-0.022, 0.135, 0.03), ...[-0.03, 0.09].map((z) => box([0.028, 0.034, 0.018], { mat: dark, r: 0.003 }).at(0, 0.113, z)),
).name('dmr').at(L, 0, 0)
box([0.022, 0.07, 0.07], { mat: dark, r: 0.004 }).at(L, 0.002, 0.115).name('dmr_mag')
group(box([0.003, 0.014, 0.055], { mat: steel, r: 0.001 }).at(-0.0165, 0.08, 0.05), cyl(0.005, 0.034, { mat: steel }).rot(0, 0, 90).at(-0.03, 0.08, 0.03)).at(L, 0, 0).name('dmr_bolt')

// ---- Finch .45: a square pistol
const P = 2
const pistol = group(handle(), guard().scale(0.9), trigger().scale(0.9), box([0.026, 0.022, 0.155], { mat: dark, r: 0.003 }).at(0, 0.03, 0.055), cyl(0.0065, 0.02, { mat: steel }).rot(90, 0, 0).at(0, 0.055, 0.142)).name('pistol').at(P, 0, 0)
group(extrude([[-0.04, 0.04], [0.14, 0.04], [0.14, 0.066], [0.132, 0.072], [-0.04, 0.072]], 0.025, { bevel: 0.002, mat: steel }).rot(0, -90, 0).sub(...[0, 1, 2, 3, 4].map((k) => box([0.04, 0.026, 0.0022]).at(0, 0.057, -0.034 + k * 0.006)), box([0.02, 0.016, 0.03]).at(-0.012, 0.066, 0.05)),
  box([0.004, 0.006, 0.006], { mat: dark, r: 0.0005 }).at(0, 0.075, 0.13), box([0.018, 0.007, 0.007], { mat: dark, r: 0.0005 }).at(0, 0.075, -0.032).sub(box([0.0045, 0.01, 0.02]).at(0, 0.0775, -0.032))).at(P, 0, 0).name('pistol_bolt')
box([0.02, 0.012, 0.04], { mat: dark, r: 0.002 }).at(P, -0.087, -0.02).name('pistol_mag')
