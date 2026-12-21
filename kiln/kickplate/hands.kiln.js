// Kickplate's gloved hands and sleeves, first person: the right round a pistol grip at the origin, the left cupped under a
// fore-end at the origin (moved to each gun's own place in the game). +Z forward, metres.
scene({ env: 'studio' })
const glove = '#3b3a34', pad = '#23231f', cloth = '#4a5140'
const hand = (s, side) => {
  // side 1: the right hand, its palm on the grip's right side and its fingers round the front; -1: the left, from beneath
  if (side > 0) {
    s.ellipsoid([-0.028, -0.034, -0.026], [0.021, 0.046, 0.036], { color: glove })
    s.capsule([-0.03, -0.004, -0.045], [-0.004, 0.02, -0.03], 0.016, 0.013, { color: glove, blend: 0.02 })
    for (const [y, r] of [[-0.018, 0.0105], [-0.04, 0.0105], [-0.061, 0.0098]]) {
      s.capsule([-0.032, y, 0.0], [-0.022, y - 0.001, 0.03], r, r, { color: glove, blend: 0.012 })
      s.capsule([-0.022, y - 0.001, 0.03], [0.014, y - 0.002, 0.031], r, r * 0.95, { color: glove, blend: 0.008 })
      s.capsule([0.014, y - 0.002, 0.031], [0.024, y - 0.003, 0.008], r * 0.95, r * 0.85, { color: pad, blend: 0.008 })
    }
    s.capsule([-0.034, 0.006, -0.006], [-0.027, 0.016, 0.026], 0.0105, 0.0098, { color: glove, blend: 0.014 })
    s.capsule([-0.027, 0.016, 0.026], [-0.006, 0.012, 0.045], 0.0098, 0.0088, { color: glove, blend: 0.008 })
    s.capsule([0.0, 0.022, -0.036], [0.022, 0.012, -0.012], 0.0125, 0.0105, { color: glove, blend: 0.014 })
    s.capsule([-0.032, -0.052, -0.05], [-0.05, -0.09, -0.12], 0.027, 0.03, { color: glove, blend: 0.03 })
    s.capsule([-0.05, -0.09, -0.12], [-0.115, -0.2, -0.36], 0.036, 0.05, { color: cloth, blend: 0.012 })
  } else {
    s.ellipsoid([0.012, -0.03, -0.005], [0.034, 0.02, 0.046], { color: glove })
    for (const [z, r] of [[-0.034, 0.0098], [-0.012, 0.0105], [0.011, 0.0108], [0.033, 0.0102]]) {
      s.capsule([0.004, -0.032, z], [-0.026, -0.018, z + 0.003], r, r, { color: glove, blend: 0.012 })
      s.capsule([-0.026, -0.018, z + 0.003], [-0.027, 0.014, z + 0.004], r, r * 0.9, { color: pad, blend: 0.008 })
    }
    s.capsule([0.034, -0.022, -0.012], [0.033, 0.01, 0.026], 0.0135, 0.0105, { color: glove, blend: 0.014 })
    s.capsule([0.024, -0.036, -0.032], [0.052, -0.075, -0.1], 0.026, 0.03, { color: glove, blend: 0.03 })
    s.capsule([0.052, -0.075, -0.1], [0.15, -0.2, -0.32], 0.036, 0.05, { color: cloth, blend: 0.012 })
  }
}
sdf((s) => hand(s, 1), { res: 150, mat: 'fabric' }).name('hand_r')
sdf((s) => hand(s, -1), { res: 150, mat: 'fabric' }).at(0.4, 0, 0).name('hand_l')
