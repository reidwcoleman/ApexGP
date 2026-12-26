# The light and the picture (engine)

Since Dec 25 `src/biscayne/engine.ts` starts the real engine (`src/biscayne/gfx/`). `?eng=1` still gives the first simple one, `?q=low|medium|high|ultra` picks the quality.

## What you must do in a material: almost nothing
Use `MeshStandardNodeMaterial` / `MeshPhysicalNodeMaterial` and give honest values. Sun, shadows, sky, the darkness of street canyons, bounce, mirrors, wet-road reflections and lamps come by themselves (custom lights node on the renderer; there are **no lights in the scene, no `scene.environment`, do not add any**). `envMapIntensity` and `envMap` do nothing.
* Albedo (linear): asphalt .05-.10, concrete .35-.5, white stucco .75-.8 (never above .82), pastel paint .45-.7, grass .06-.12, dry sand .45, black rubber .03. If something looks too dark or bright, first check its colour, not the light.
* Roughness is what makes things real: asphalt .85-.95, stucco .8-.9, painted metal .3-.5, glass .03-.08, lacquer `clearcoat: 1, clearcoatRoughness: .01-.03`.
* Emissive in **real units**: `m.emissiveNode = color.mul(nits(n))` with `nits` from `gfx/surface.ts` (n = candela per square metre): lit room through a window 10-60, shop window 200-600, phone 400, neon tube 800-2500, brake lamp 2000, headlamp lens 20000, LED wall 3000. It follows the exposure of the hour: by day the same sign is hardly seen beside the sun, as in life. A plain number like `emissive 2` glows at every hour.
* Leaves, awnings, umbrellas, cloth: `(m as any).thinNode = vec3(r,g,b)` = the colour of sunlight that comes *through* (leaf .16,.26,.03). Skin: `(m as any).skinNode = float(1)` lets light creep round the edge of the shade, red first.
* Things that must not write a false mirror normal: `transparent = true` materials leave the normals behind them alone.
* The depth buffer runs from 1 (near) to 0 (far), 32-bit float: 6 mm markings do not flicker at 1 km. `polygonOffset` keeps its usual meaning (negative = nearer): the engine turns it round.
* If you move vertices in the shader, also set `positionPrevious` (or keep it slow).

* A material property that ends in `Node` belongs to the program: change it and the program is built anew. Use `uniform()`s for what changes.
* **Every different node graph is one more program to build** (picture + reflections + shadow, 0.1-0.3 s each on a cold start). Share materials; put differences in vertex data, instance data or textures, not in constants typed into the graph.
* At most 16 samplers per material; the engine uses 5, so up to 11 filtered textures (use texture arrays, atlases). `NearestFilter` textures need none.

## Helpers in `src/biscayne/gfx/surface.ts`
`wetSurface({color, roughness, normal, porosity, puddle, height}) -> {color, roughness, normal, water}` darkens and polishes by `U.wet`, puddles by world place, rings by `U.rain`; `puddleMask(xz, amount)`, `ripples(xz)`, `nits(n)`, `coatPaint({color, flake})`.
`U` (`uniforms.ts`): time, dt, night, wet, rain, cloud, sunDir (sun or moon), sunColor, wind, eye, unit (scene light per lux).

## Layers
`import { LAYER } from '../gfx/shadows'`: 0 = everything (default). `LAYER.main` (3) = in the picture and shadows, not in the player's reflections: **the player's own car belongs here** (`o.traverse(x => x.layers.set(3))`), also detail nobody misses in a mirror. `LAYER.reflect` (2) = only in reflections (cheap stand-ins). `LAYER.shadow` (4) = only casts a shadow (cheap stand-ins with `castShadow`). `object.userData.noReflect = true` also keeps an object out of reflections.

## Shadows
Four maps around the player: 22, 76, 260, 860 m wide; the third every 3rd frame, the last every 9th. Beyond that the heights of `buildings.binz` shade the city for nothing. `castShadow` costs a draw in every map the object touches; the engine skips single meshes smaller than about a dot and a half. Never use `DynamicDrawUsage` tricks: a buffer goes to the chip when its `needsUpdate`/version changes, not otherwise. Alpha-tested leaves: keep the shadow material simple, or give `castShadow` to a coarser LOD.

## Lamps
`ctx.lamps.add({x,y,z,r,g,b,power,reach,dir,on,night})`: `power` in **candela**: street lamp 2000-4000, bollard 60, wall lamp 100-200, metre of neon 50-100, shop window 200-400, headlamp 15000-25000 with a narrow `dir`, tail lamp 15, brake lamp 60. `reach` = where it ends (m): street lamp 25-30, neon 10-14, headlamp 60-80. Colour with the largest part 1: warm LED 1,.78,.5; neutral 1,.9,.78; sodium 1,.55,.18.
Lamps on walls should have `dir: [nx, 0, nz, -0.1]` (away from the wall), or they shine through the building. Up to 640 around the player shine at once, 24 per 8 m cell: a neon tube is 2-4 lamps, not 20. Thousands may be registered; far ones light the ground through a map. `night: false` = also by day. Moving lamps: just change x, y, z, dir of the handle.

Standing lamps without an `on` function also feed the city's light map (far streets, glow between walls); lamps with `on` do not. Narrow strong lamps (cos > .8, over 2500 cd) get a beam in the damp air by themselves.

## Units
`U.unit` = scene irradiance for one lux; it follows the sun's altitude (4.4e-5 at noon, 2e-3 at sunset, 0.055 at night), so a scene value of 1 always is "about as bright as a well-lit pale wall". Sun at noon about 5, clear sky about 1.2 (irradiance). Eye adaptation then moves the picture by at most a stop or so. The sun goes the way it goes in late March, due west in the evening, so golden light comes straight through the cross streets of the beach: up at 6:54, down at 18:12. Dawn and dusk run at half speed (`turn()` in `atmos.ts`): golden till 18.2, blue hour round 19, dark at 19.4; `env.night` 0..1 follows.
`env`: `hour`, `cloud` (0 .1 clear with a few heaps, .25 usual, .6 much, 1 overcast), `rain`, `wet`, `wind`. After a jump of the hour the clouds take about a dozen frames to follow.

## How a frame is made (`gfx/`)
`real.ts` runs it. `atmos.ts` air tables, sun, units. `clouds.ts` marched cumulus and cirrus into a picture of the whole sky, a strip a frame, faded in. `city.ts` map of the whole city at 8 m: open sky at four heights (geo/skyvis.webp), height of the skyline's shadow (from buildings.binz, 9 cheap steps when the sun moves), light of all lamps, shadows of the clouds. `env.ts` sky, sky by roughness, the player's surroundings (one side of a cube every other frame). `shadows.ts`. `lamps.ts`. `light.ts` the one light function for every material. `screen.ts` half-size depth, mirrors, occlusion + bounce, frame joining (upscaling), glow, exposure, camera look, photo lens. `rain.ts`, `surface.ts`. `simple.ts` = the picture without WebGPU.
Mirrors, occlusion and bounce are worked out from this frame and used by the materials in the next one, looked up where the surface was then. That is why wet roads, paint and glass all get them without doing anything.

## What costs what (M1, 1600x900, high, measured with `BB.bench` and `BB.eng.costs()`)
Empty stage 4.2 ms altogether (processor 0.6). Shading everything on the screen once about 5-6 ms: sun shadows 2-3, mirrors 1.5, screen light 1.5, contact 1, lamps .5. Three draws cost about 7 microseconds of processor per object **per pass** (picture, each shadow map, reflections): merge and instance. Leaves cost most: every layer of cut-out cards is shaded, so keep them few and tight, set `thinNode` (cheaper light path) and use far LODs early.
Qualities (inner size; widest finished picture): low .6, 1280 dots, no mirrors, occlusion or contact shadows, 8 lamps a cell; medium .58, 1600; high .67, 1920; ultra .85, 2560. The inner picture shrinks by itself (down to `min`) when more than a tenth of the frames come late (over 21.5 ms), and grows back after some seconds without late ones; a step up that brings late frames is taken back and tried again later.

## For tests
`BB.eng.screen.show.value = 1..6` movement, joined frames, occlusion, bounce, mirrors, normals+gloss (0 = picture). `BB.eng.screen.photo = {focus: 6, stop: 1.8}` depth of field. `BB.eng.costs()` ms of each part. `?gpu` then `BB.eng.timings()`. `?cut=sun,contact,screen,mirror,lamps` leaves light out. `?dyn=0` fixed inner size. `?salt=7` first-visit (cold) shader time. `BB.eng.pending` programs still being built: things appear when theirs is ready, the picture never waits. **While loading, `await (window.BB?.eng ?? eng).warm(objects)`** (also `ctx.sys.engine.warm`) builds them ahead.
`?only=_engine_test` the engine's yard (street, balls, neon, 300 lamps); `?only=_engine_ground,buildings,props&at=2940,-357,0` real streets on a plain ground.

## Movement, joining, exposure (Dec 25, evening)
* **Movement of things** (`real.ts`, "(4)"): the engine keeps each object's old place itself; a thing in several pieces, or one that was out of sight, no longer gets a false movement. Materials with `transparent = true` never write movement (smoke, glass, marks keep that of what is behind them): before, one puff of tyre smoke smeared half the screen.
* **Movement blur**: the shutter is open `screen.shutter` = 1/260 s whatever the frame rate, at most 1.8 % of the picture height long; 0 on a cut. A camera cut is found by itself (a jump of more than 2.2 m beyond the car's way, or a turn over 25 degrees in a frame) and forgets the old frames.
* **Joining frames**: what was just uncovered (another surface nearer in the last frame, or a moving thing on a standing one) starts anew, filled only from dots of the same surface. Shade and mirrors for uncovered places are looked up where the screen had the same distance; right behind the player's car always so (`tail` in `light.ts`): its shade travels with it.
* **Exposure**: the eye may open 4.2 times by day (it used to stop at 2, so shaded streets stayed murky). `screen.local` lifts dark parts and holds bright ones by a wide average of the picture (.30 day, .14 night). The film draws very bright colours in before the curve: brake lamps stay red, sodium amber.
* **Haze round lamps**: real values for clear air (nearly nothing), eight times that in full rain. Far lamps are points.
* **Rain**: streaks at least a dot wide, crowns on the ground (`c.ground.at`), a few soft drops on the camera's glass (`screen.wetLens`, none in the driver's seat or with a free camera).
* **Tests**: `BB.tick(n, dt)` draws n frames of exactly dt seconds and stands still, `BB.pause(false)` goes on: frames that follow each other can be compared whatever the load. `BB.eng.screen.exposure(BB.ctx.renderer)`. `?cut=uncover`.
* **WebGL**: works in the whole game without people (their system needs WebGPU); the first start takes about a minute of shader building.

## Only what is seen (Dec 26, `gfx/parts.ts`)
* **Pieces**: `mesh.userData.parts` (`Parts`: start, count, box in the world, wall, house) cuts one big mesh into pieces of its index list. Each pass (picture, every shadow map, reflections) draws only the pieces inside its own view, side by side ones as one draw. The buildings give a piece per house, and near fronts one per wall and four storeys (`Buf.mark`, `storeys()` in `build/fronts.ts`); a wall seen from behind is left out. New geometry in `build/` belongs to the piece that was begun last: call `mark` when something begins that can be seen from elsewhere.
* **Horizon**: how high the houses reach in 1024 directions, by distance (counted anew every 1.4 m, .3 ms). `eng.horizon.hidden(x, z, halfWidth, top)` = true when houses surely hide it. Used for houses, their pieces and squares of props. Shadows never ask it. `?whole=1` or `BB.eng.parts.off = true` draws everything, `BB.eng.horizon.on = false` hides nothing behind houses.
* `scene.matrixWorldAutoUpdate` is off: `frame()` works out all places once instead of six times. Whoever renders the scene outside `frame()` with new objects calls `scene.updateMatrixWorld()` first.
* **Shader rules that paid off on the M1**: looks at pictures written out side by side (vec4 of four) beat loops with a running count; no local arrays with a running index (they go to slow memory); lists read in a loop belong in a uniform buffer (`LAMP_BUF`), not in a float picture; an extra pass that reads the shadow maps costs about 1 ms however small it is. Rolling dice between two pictures shows as a dot pattern when they differ much.

## Light and edges, second pass (Dec 26, night)
* **"Moves by itself" has one measure**: more than one dot a frame (`lastZ` writes it, `taaJoin` and `cityLight` ask it), with a band around it in which either answer is right. When writer and reader had different limits (0.4 and 1.25 dots), every slow walker lost his old frames in every frame: that was the stair-stepped, black-blocked crowd.
* **Lamp lists**: a full cell (24) drops its faintest lamp. When it dropped whoever came last, light and wet mirrors ended at the borders of the 8 m cells.
* **Narrow lamps** (`dir[3]` over .8) are headlamps: wide, flat, soft on all sides, a tenth above the horizon, no burnt patch close by. Anything else that shines narrowly takes `dir[3]` up to .8.
* **Small bright things in the surroundings' picture** are held at 2 (blurred levels) and in the bounce at .45 by night: a green traffic light over the car used to colour the street, cars and faces teal.
* **Rain at night** is lit by the lamps (`DROP_LIGHT`): drops shine before a lamp; a second fall to 42 m is drawn only at night. 0.2 to 0.4 ms, in rain only.
* **Clouds**: every quarter hour of the clock has its own sky after a jump of the hour (`Clouds.other`); the picture of the sky is read with a smooth curve (four looks).
* **Golden hour**: `BOUNCE.w` = how golden (more light from sunlit walls), `screen.tint` warm; a little cooler in the blue hour.
* **Ground far off at a flat angle** (beyond 45-90 m) gets no screen shade: it crawled on the bay. Far water has roughness .57 and so no single mirror rays.

## Edges, mirrors, night (Dec 26, last pass)
* **A rim of a mover's colour** stayed on the ground behind him as rows of dots: the dot had lain under the 3 x 3 brush of his edge in the last frame and did not any more, so nothing threw its old colour away. `taaJoin` now asks the same nine-dot square of the last frame (`oc`, with the last frame's nudge) for his mark, and for anything much nearer while the camera moves.
* **Where only one picture is there** (`n` under 5.5, edges of movers): `onePic`, sixteen dots under a brush that lies along the edge. No stairs, no mixing by chance.
* **Black dots on flat ground from 20 m on** were contact shade: the next dot of the same road lies half a metre deeper. `contact` allows for that (`foot`) and ends where a dot covers more than its reach.
* **Mirrors**: what is over 1.5 to 7 m away comes out of the last finished picture (`glow.d0`), held at 3.5 by night. The surroundings' picture is read one level softer and held at .9 (wet ground) or 1.6 (paint) by night: that was the cyan and pink specks. Highlights of lamps end at 5 and 2.6.
* **Far mirror of water**: three fixed rays and a soft picture instead of one ray by chance.
* **Night costs**: a lamp that gives a dot under .0025, shines on its back, or a faint one on a rough thing is left out; under street lamps the moon's shade is not looked up; by moonlight one shadow map a frame. Leaving lamps out of a cell by their *share* gives hard edges at the cells: only an absolute limit works (`LEAST`).
* To see how a repair of the joining does, let several versions run side by side on the same frames (own pair of targets each, `BB.eng.screen.P.taa[k].render` wrapped) and end `BB.tick` with one long step (.075 s): that is what a hitch looks like.

## Feet on the ground, sharp lacquer, midday (Dec 26, morning)
* **`gfx/foot.ts`: the dark under things.** The picture cannot know that a car takes the sky from the road under it (nobody ever sees its underside), so cars in the shade floated. Every mover within 74 m (`ctx.movers`: hl, hw, yaw, y at the ground) now lays a shade in closed form over `gi.last` (after the copy, never into the joined one: it would pile up frame by frame): beside the car the half sky its side covers, below it only what comes in through the gap at the sills. No sun needed. `mover.noShade = true` leaves one out. `BB.eng.skip.add('foot')` turns it off.
* **Shade by lamps** (same file, `lamps.see`, half size, 1 = all light): the two lamps that give most light where a car or a person stands (looked up every ten frames; what the third gives is taken off, so nothing jumps) throw a soft shade of the known box or body on the ground. Up to 90 shades, 39 m. Lamps have no other shadows; walls, poles and bins throw none.
* **Surroundings' picture**: 512 dots a side on high (was 256, read at 128). Lacquer and glass read it exactly as soft as they are (`log2(r*r*..)`), no blurred copy laid over it: that was the "dust" on the paint. On the move (over 3 m/s) level 1 is used, because its levels are made only when all six sides are new; standing still a side is drawn every third frame. `?cube=256` for comparisons. At night lights are held back **while the picture is drawn** (`TUNE.y`, `cityHaze`), not after filtering: a clipped soft dot was a hard white square in every puddle.
* **Wide half shade fell into dots**: the joining of frames threw the old frames away wherever nine neighbours happened to agree. `sunSeen` now says how much of its tone is chance (`gbuf.w` = 1 - half of it), and there the joining believes the old frames. (`gbuf` therefore has blending only for see-through materials, see `real.ts` "(1)".)
* **Midday**: with the sun over 14 to 38 degrees more contrast (1.17), colour (1.17) and less lifting of the shade (`local` .2): noon had an evening's soft curve and looked grey.
* **Tried and thrown away**: a coarse map of the highest blocker beside each shadow map. Good edges, but reading 2 x 2048 x 2048 depths each frame costs 3.5 ms on the M1.
* **Comparing two engines**: copy `src/biscayne` under a NEW name with a page of its own (the dev server keeps what it once served under a name), load both in one browser, pause both, draw still frames in turn.

## Night streets, grazing sun, edges at speed, start (Dec 26, noon)
* **Black streets at night** had three causes. (1) A headlamp was filed in every cell of the disc around it; a queue of cars filled the lists (24 names) and street lamps fell out, so the road ended in black at the border of a cell. Now a narrow lamp is filed only in cells its cone passes, and counts a fifth when a list is full. (2) Street lamps stand 50 m apart and reached 28 m: 36 now (`props/place.ts`). (3) Nothing else gave light: between towers (`town` in `cityLight`, from the share of open sky) the glow of the city is worth several times the moon, and the moon's shade is soft there.
* **Headlamps on the road**: on ground they give a tenth of their light on top of what the flat angle leaves (`cityLamps`), and the player's have 20000 cd. Pool from 3 to about 30 m.
* **`lamps.see` has two channels**: r = the dark under things (all lamps), g = that and the shades cast by the two strongest street lamps (all but headlamps). With one channel a car's shade by a street lamp was cut out of another car's headlamp pool.
* **Grey blotches where the sun grazes**: `sunSeen` compares every look at the map with the depth the surface itself has there (`gr`, slope up to 7), not with that of the dot. And the shadow caster of street cars is the coarse model, 1 to 4 % smaller than the car (`fleet.ts`).
* **Dotted edges against a bright sky**: the last pass (`cameraLook`) takes the movement of the nearest of five dots, or dots of a trunk's rim stay sharp between smeared neighbours; no sharpening where neighbours differ by more than .3 to .6 of the film's range; `taaJoin` asks the nearest thing (not the dot) whether something moves, then takes the wide brush and the same share of the new picture everywhere.
* **`eng.mood`** `{key, contrast, colour}`: another place's own film (the garage). Put it back when you leave.
* **Start**: `main.ts` builds the programs of the street cars and of the player's whole car before the first frame (`eng.warm`), blood in the first frames. In the first 14 s: one frame of 267 ms on the first run after a change of shaders, none over 45 ms on the next (before: 217 ms twice, 133 ms, fifteen over 45).

## Measuring
`tools/biscayne/heavy.sh gpu node tools/biscayne/perf.mjs "hour=17.6&q=high" '["ocean_drive_10","brickell_ave+rain","ocean_drive_10+night"]' fps,bench,who,groups` (all words: see its head). `glide:Brickell Avenue` carries the car down a street at 45 m/s and counts long frames (use `auto=0`). `same` compares the picture with and without leaving things out. Compare versions on a still place (`traffic=0&crowd=0`, no autopilot): with traffic two loads differ by 2 ms.
