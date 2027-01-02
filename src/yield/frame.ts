/** how one moment of the world is written down: the same numbers go from the physics to the picture and into the replay */
export const WH = 20      // per wheel: middle 3, axis 3, angle, forward 3, squash, ground normal 3, load, slip, surface, flat, off, speed
export const HEAD = 48
export interface Layout { n: number; wheels: number; nodes: number; hurt: number; size: number }
export const layout = (n: number, wheels: number): Layout => { const w = HEAD, p = w + wheels * WH, h = p + n * 3; return { n, wheels: w, nodes: p, hurt: h, size: h + n } }
// head: 0-2 middle, 3-5 speed, 6-8 up, 9-11 forward, 12 km/h, 13 rpm, 14 gear, 15 throttle, 16 brake, 17 steer, 18 temp, 19 health, 20 coolant, 21 fuel, 22 fire, 23 leak, 24 g forward, 25 g side, 26 rocket fuel, 27 rocket burning, 28-33 glass, 34 live, 35 broken joints, 36 on, 37 damage, 38 fold (work this frame), 39-41 where, 42 scrape, 43-45 where, 46 drive ok, 47 asleep
