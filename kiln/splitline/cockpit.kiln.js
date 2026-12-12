// Splitline: the rider's view of a 1000 cc sport bike. Front faces +Z, origin on the ground under the top of
// the steering head. Parts named 'bars' (clip-ons, clamp, levers, gloves: they steer), 'body' (tank, fairing,
// screen, dash housing, mirrors) and 'sleeves' (the rider's forearms, posed by the game).
scene({ env: "overcast" })
const mat = (n, o = {}) => [n, o]
camera({ from: [0, 1.27, -0.58], at: [0, 0.88, 1.4], fov: 78 })

const paint = mat('car-paint', { color: '#1f5fa8', roughness: 0.28 })
const black = mat('plastic-matte', { color: '#1c1d1f', roughness: 0.62 })
const satin = mat('plastic', { color: '#232427', roughness: 0.42 })
const alloy = mat('aluminum', { roughness: 0.38 })
const anod = mat('plastic', { color: '#2a2c30', roughness: 0.3 })
const gold = mat('brass', { color: '#d9b35a', roughness: 0.3 })
const rub = mat('rubber', { color: '#262626', roughness: 0.85 })
const glove = mat('paint', { color: '#e2e0da', roughness: 0.6 })
const gloveDark = mat('leather', { color: '#2b2c2e', roughness: 0.5 })
const armour = mat('plastic', { color: '#3a3b3e', roughness: 0.35 })
const jacket = mat('leather', { color: '#1d1e20', roughness: 0.48 })
const screenGlass = mat('tinted-glass', { color: '#3a4652', opacity: 0.45 })
const lcd = mat('screen', { color: '#272a2e' })

// ---- steering: top triple clamp, fork caps, stem nut, clip-ons, grips, levers, reservoirs
const clamp = extrude({ outer: shapes.smooth([[-0.2, -0.03], [-0.13, 0.07], [0, 0.1], [0.13, 0.07], [0.2, -0.03], [0.12, -0.09], [-0.12, -0.09]], 40),
  holes: [shapes.circle(0.03, 28).map(([x, y]) => [x - 0.105, y - 0.005]), shapes.circle(0.03, 28).map(([x, y]) => [x + 0.105, y - 0.005])] }, 0.028, { bevel: 0.004 })
  .rot(90, 0, 0).at(0, 0.86, 0).mat(...anod).name('clamp')
const nut = cyl(0.026, 0.03, { seg: 6, r: 0.003 }).at(0, 0.885, 0).mat(...alloy)
const capL = cyl(0.026, 0.05).at(-0.105, 0.885, 0.005).mat(...gold)
const capR = capL.clone().at(0.105, 0.885, 0.005)
const adjL = cyl(0.008, 0.02).at(-0.105, 0.92, 0.005).mat(...gold)
const adjR = adjL.clone().at(0.105, 0.92, 0.005)
const forkL = cyl(0.027, 0.12).at(-0.105, 0.8, 0.02).rot(-24, 0, 0).mat(...gold)
const forkR = forkL.clone().at(0.105, 0.8, 0.02)

function clipOn(s) {
  const p = []
  const clampRing = cyl(0.034, 0.05).at(s * 0.105, 0.835, 0.0).mat(...anod); p.push(clampRing)
  // the bar: out and back, slightly down
  const bar = tube([[s * 0.13, 0.836, 0.0], [s * 0.22, 0.83, -0.035], [s * 0.3, 0.822, -0.07]], 0.011).mat(...anod); p.push(bar)
  // grip
  const grip = tube([[s * 0.29, 0.823, -0.066], [s * 0.42, 0.812, -0.115]], 0.0165, { rseg: 18 }).mat(...rub); p.push(grip)
  const end = sphere(0.022).scale(0.7, 1, 1).at(s * 0.432, 0.811, -0.119).mat(...anod); p.push(end)
  // switch cube
  const sw = box([0.05, 0.05, 0.055], { r: 0.012 }).at(s * 0.262, 0.829, -0.053).rot(0, s * 22, 0).mat(...black); p.push(sw)
  // lever perch + reservoir
  const perch = box([0.045, 0.035, 0.04], { r: 0.008 }).at(s * 0.235, 0.84, -0.015).rot(0, s * 22, 0).mat(...black); p.push(perch)
  const res = cyl(0.018, 0.045, { r: 0.004 }).at(s * 0.205, 0.875, -0.02).mat(...mat('frosted-glass', { color: '#cdbf8a' })); p.push(res)
  const resCap = cyl(0.02, 0.01).at(s * 0.205, 0.9, -0.02).mat(...black); p.push(resCap)
  // lever: blade in front of the grip
  const lever = tube([[s * 0.25, 0.835, 0.01], [s * 0.33, 0.83, -0.03], [s * 0.41, 0.822, -0.07]], 0.0065).mat(...alloy); p.push(lever)
  return p
}

// ---- gloves: sculpted around the grips (left hand, then mirrored), forearm sleeve heading back to the camera
function hand(s) {
  return sdf(b => {
    const X = (x) => s * x
    // palm + back of hand around the grip
    b.ellipsoid([X(0.36), 0.832, -0.088], [0.05, 0.034, 0.058], { color: '#e4e2dc', blend: 0.02 })
    // fingers curling over the top of the grip toward the front
    for (let i = 0; i < 4; i++) {
      const x = X(0.33 + i * 0.022), y = 0.843 - i * 0.0018, z = -0.074 - i * 0.012
      b.capsule([x, y + 0.012, z - 0.03], [x + X(0.004), y + 0.03, z + 0.012], 0.0115, 0.0105, { blend: 0.012 })
      b.capsule([x + X(0.004), y + 0.03, z + 0.012], [x + X(0.003), y + 0.005, z + 0.034], 0.0105, 0.0095, { blend: 0.01 })
    }
    // thumb under the bar
    b.capsule([X(0.335), 0.815, -0.1], [X(0.31), 0.8, -0.06], 0.012, 0.011, { blend: 0.015 })
    // wrist + gauntlet cuff
    b.capsule([X(0.37), 0.84, -0.12], [X(0.38), 0.88, -0.23], 0.036, 0.046, { blend: 0.03, color: '#e4e2dc' })
    b.capsule([X(0.38), 0.875, -0.22], [X(0.385), 0.9, -0.29], 0.05, 0.052, { blend: 0.012, color: '#2b2c2e' })
    // hard knuckle armour + finger panels
    b.box([X(0.365), 0.862, -0.095], [0.06, 0.012, 0.03], { round: 0.006, blend: 0.006, color: '#3a3b3e', rot: [10, s * 18, s * -6] })
    b.ellipsoid([X(0.372), 0.858, -0.12], [0.03, 0.01, 0.018], { color: '#2b2c2e', blend: 0.006 })
  }, { res: 110, mat: 'paint' }).mat(...glove)
}
function sleeve(s) {
  return sdf(b => {
    b.capsule([s * 0.385, 0.895, -0.27], [s * 0.37, 0.99, -0.6], 0.047, 0.06, { blend: 0.02 })
    b.capsule([s * 0.388, 0.9, -0.3], [s * 0.38, 0.93, -0.36], 0.05, 0.05, { blend: 0.03 })
  }, { res: 70, mat: 'leather' }).mat(...jacket)
}

const bars = group(clamp, nut, capL, capR, adjL, adjR, forkL, forkR, ...clipOn(-1), ...clipOn(1), hand(-1), hand(1)).name('bars')
const sleeves = group(sleeve(-1), sleeve(1)).name('sleeves')

// ---- body: tank, upper fairing + screen, dash housing, mirrors, frame spars
const tank = loft([
  { at: [0, 0.82, -0.03], size: [0.22, 0.08], p: 3 },
  { at: [0, 0.85, -0.14], size: [0.4, 0.15], p: 3 },
  { at: [0, 0.845, -0.3], size: [0.42, 0.17], p: 3.2 },
  { at: [0, 0.8, -0.46], size: [0.34, 0.17], p: 3 },
  { at: [0, 0.74, -0.58], size: [0.24, 0.13], p: 2.6 },
], { seg: 48, steps: 32 }).mat(...paint).name('tank')
const tankCap = cyl(0.045, 0.012).at(0, 0.925, -0.2).mat(...alloy)
const tankCapRing = torus(0.05, 0.006).at(0, 0.923, -0.2).mat(...black)
const spars = [-1, 1].map(s => tube([[s * 0.14, 0.78, 0.04], [s * 0.2, 0.74, -0.2], [s * 0.22, 0.7, -0.45]], 0.035, { rseg: 16 }).mat(...alloy))

// upper fairing: nose cowl ending just in front of the dash, an inner black panel facing the rider, side panels
const cowl = loft([
  { at: [0, 0.8, 0.64], size: [0.14, 0.1], p: 2.2 },
  { at: [0, 0.86, 0.5], size: [0.44, 0.2], p: 2.6 },
  { at: [0, 0.89, 0.34], size: [0.6, 0.2], p: 3 },
  { at: [0, 0.885, 0.27], size: [0.64, 0.18], p: 3.2 },
], { seg: 48, steps: 28 }).mat(...paint).name('cowl')
const cowlBlack = loft([
  { at: [0, 0.885, 0.255], size: [0.6, 0.16], p: 3.4 },
  { at: [0, 0.875, 0.235], size: [0.56, 0.13], p: 3.4 },
], { seg: 40, steps: 4 }).mat(...satin)
const sidePods = [loft([
  { at: [0.3, 0.86, 0.3], size: [0.05, 0.18], p: 3 },
  { at: [0.34, 0.82, 0.12], size: [0.07, 0.26], p: 3 },
  { at: [0.32, 0.76, -0.04], size: [0.05, 0.2], p: 3 },
], { seg: 24, steps: 16 }).mat(...paint).mirror('x')]
const screen = loft([
  { at: [0, 0.975, 0.3], size: [0.44, 0.012], p: 2.4 },
  { at: [0, 1.04, 0.36], size: [0.36, 0.012], p: 2.4 },
  { at: [0, 1.09, 0.43], size: [0.24, 0.012], p: 2.2 },
], { seg: 32, steps: 12 }).mat(...screenGlass).name('screen')

// dash: housing, round tacho dial at left, rectangular LCD at right (the game draws live numbers onto 'lcd' + 'tacho')
const dashBox = box([0.25, 0.11, 0.05], { r: 0.014 }).at(0, 0.965, 0.2).rot(22, 0, 0).mat(...satin).name('dashhousing')
const tachoRim = torus(0.044, 0.006).rot(-68, 0, 0).at(0.06, 0.972, 0.172).mat(...alloy)
const tacho = cyl(0.043, 0.004).rot(-68, 0, 0).at(0.06, 0.971, 0.174).mat(...lcd).name('tacho')
const lcdPanel = box([0.1, 0.07, 0.004], { r: 0.003 }).rot(22, 0, 0).at(-0.055, 0.968, 0.174).mat(...lcd).name('lcd')
const lights = [-0.02, 0.0, 0.02].map((x, i) => sphere(0.004).at(x - 0.055, 1.012, 0.19).mat(...mat('emissive', { color: ['#2bd46a', '#e8a41c', '#e23a2a'][i], emissiveIntensity: 1.5 })))

// mirrors on stalks off the fairing
const mirrors = [-1, 1].map(s => {
  const stalk = tube([[s * 0.28, 0.9, 0.3], [s * 0.33, 0.96, 0.29], [s * 0.36, 0.99, 0.28]], 0.008).mat(...black)
  const head = sphere(0.05, { seg: 32 }).scale(1.55, 0.62, 0.5).at(s * 0.39, 1.0, 0.285).mat(...paint)
  const glass = box([0.135, 0.052, 0.004], { r: 0.012 }).at(s * 0.39, 1.0, 0.26).mat(...mat('chrome', { roughness: 0.08, color: '#9aa3ab' }))
  return group(stalk, head, glass)
})

group(tank, tankCap, tankCapRing, ...spars, cowl, cowlBlack, ...sidePods, screen, dashBox, tachoRim, tacho, lcdPanel, ...lights, ...mirrors).name('body')
