# Biscayne: how the game fits together

Open-world driving in the **real Miami** at true size: South Beach (Ocean Drive, Collins, Washington, Alton), South Pointe, the MacArthur and Venetian
causeways with their islands, Downtown, Bayfront, Brickell, Overtown, Wynwood's south edge. You drive a supercar. Browser, Three.js r186 on **WebGPU + TSL**.
What the owner asked for, in his words: *"extremely realism open world game where you drive through the streets of Miami with a super car, the graphics should
just be like insanity, and make the NPCs be good and the people look realistic and good."* Judge everything against **photographs** of the place, not against other browser games.

Rules of the house: metres, x = east, y = up, z = SOUTH. Origin = lat 25.7770, lon -80.1600; x = (lon+80.16)*cos(25.777°)*111319.49, z = -(lat-25.777)*110574*1.0017 (use exactly this,
`tools/biscayne/geo/proj.py`). Map box lat 25.752..25.802, lon -80.208..-80.115. Sea level y = 0. Tiles 256 m, named by floor(x/256)_floor(z/256).
yaw 0 faces south (+z), forward = [sin yaw, cos yaw].

## Files
| who | owns |
|---|---|
| geo | `tools/biscayne/geo/*`, `public/biscayne/geo/*` |
| engine | `src/biscayne/engine.ts`, `src/biscayne/gfx/*`, `src/biscayne/uniforms.ts` (add only), `public/biscayne/sky/*` |
| buildings | `src/biscayne/sys/buildings.ts`, `src/biscayne/build/*`, `public/biscayne/facade/*`, `tools/biscayne/facade/*` |
| cars | `src/biscayne/sys/cars.ts`, `src/biscayne/cars/*`, `tools/biscayne/blender/cars/*`, `public/biscayne/cars/*` |
| people | `src/biscayne/sys/people.ts`, `src/biscayne/people/*`, `tools/biscayne/people/*`, `public/biscayne/people/*` |
| props | `src/biscayne/sys/props.ts`, `src/biscayne/props/*`, `tools/biscayne/blender/props/*`, `public/biscayne/props/*` |
| ground | `src/biscayne/sys/ground.ts`, `sys/water.ts`, `src/biscayne/ground/*`, `public/biscayne/ground/*`, `tools/biscayne/ground/*` |
| life | `src/biscayne/sys/traffic.ts`, `sys/crowd.ts`, `src/biscayne/life/*` |
| play | `src/biscayne/sys/player.ts`, `sys/audio.ts`, `sys/hud.ts`, `src/biscayne/play/*`, `public/biscayne/audio/*`, `public/biscayne/ui/*` |

`ctx.ts`, `shared.ts`, `bx.ts`, `main.ts` are common: small additions are fine, never break what is there. **Never touch another builder's files** (tell them through your report). Never commit, push, stash or reset: the lead does git.
Every file under `src/biscayne/sys/` is picked up by itself: `export default { name, init(ctx), update(dt, t), stats() }`; no other start-up code. Other parts are reached through `ctx.sys.<name>` at use time (they may be missing: cope).

## Working on this Mac (M1, 16 GB, shared by six builders)
* Dev server is already running: http://localhost:5391/biscayne.html (no hot reload). Do not start another, do not kill it, do not edit package.json or vite configs.
* See your work: `tools/biscayne/heavy.sh gpu node tools/biscayne/view.mjs "only=ground,buildings&hour=17.6" shots/<you>_x.jpg '[["BB.cam(x,y,z,lookx,looky,lookz,fov)",900],["BB.bench(30)",100]]'`, then open the picture with Read. `only=` starts just the parts you need. Several cameras per run.
  `BB.bench()` = true ms per frame, `BB.stats()`, `BB.ctx`, `BB.ctx.env.hour = 20`.
* **Every** Chrome run goes through `tools/biscayne/heavy.sh gpu`, every Blender run through `heavy.sh blender`, long Python/Node jobs (>20 s) through `heavy.sh cpu`: one at a time across all builders. Scripts should finish in about a minute; split longer work. Tool calls time out at 10 minutes. No background jobs left running, no watch modes.
* Python: `assets-src/biscayne/venv/bin/python` (numpy, scipy, shapely, pillow, mapbox_earcut, networkx, requests). Blender 5.2: `blender -b --python x.py -- args`.
* Raw downloads go to `assets-src/biscayne/<you>/` (git-ignored). What ships goes to `public/biscayne/<you>/`. **Shipping budget in MB**: geo 14, facade 10, cars 22, people 16, props 10, ground 10, sky 6, audio 5.
* Disk: keep `assets-src` additions under 4 GB each.
* Data files are BX (`src/biscayne/bx.ts`, `tools/biscayne/bx.py`, `bx.mjs`), extension `.binz`. Pictures: webp (quality 80-90) or jpg.
* Type-check your files: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep src/biscayne`.
* Licences: CC0 first (Poly Haven, ambientCG), CC-BY and MIT fine with credit, ODbL for OpenStreetMap, public domain for USGS. Nothing ripped from games. No real brand names, logos or badges on cars, shops or hotels: invent them (street and district names are real). Write each source to `docs/biscayne/credits/<you>.md` (title, author, link, licence, what was changed).

## The look (engine)
MRT pass (`output`, `normal`, metal/rough, `velocity`) -> contact shade, reflections, bounce light -> temporal upscale -> glow -> film curve. Materials are `MeshStandardNodeMaterial` / `MeshPhysicalNodeMaterial` with TSL nodes; import from 'three/webgpu' and 'three/tsl' only, no GLSL, no WebGLRenderer, no onBeforeCompile.
Shared uniforms: `U` in `uniforms.ts` (time, night, wet, rain, wind, sunDir...). Emissive above ~1.2 glows. Anything whose vertices move in the shader must also give the last frame's position (`positionPrevious`) or be slow enough not to smear.
Small lights go through `ctx.lamps.add(...)`; never put lights in the scene yourself. Shadows: set castShadow only on what matters; small things far away must not cast.
Frame budget at 1600x900 on this Mac, everything on: **24 ms at most (aim 16)**: main pass 7, shadows 3, post 5, processor 5. Triangles in view under 3 M; draw calls under 700: instance, merge, batch.
LOD changes must not be seen: fade by dither (`screenCoordinate` noise + alphaTest/discard) over ~0.3 s or a distance band.

## Map data, made by geo, in `public/biscayne/geo/`
All positions world metres (f32) unless "local" is said. `KIND` numbers are in `ctx.ts`.

`map.json`: `{ origin, bounds:[x0,z0,x1,z1], tile:256, tiles:[[ix,iz],...] (tiles with ground), streets:[{name, pts:[[x,z],...], cls}] , zones:[{id,name,poly}], places:[{id,name,x,z,yaw,zone}] }`
 - zones: ocean_drive, south_beach, south_pointe, sunset_isles, venetian, macarthur, star_island, palm_island, downtown, bayfront, brickell, brickell_key, overtown, wynwood, edgewater, little_havana, port. Places = good spots standing ON a lane with the yaw of the lane (start: Ocean Drive & 10th St heading north).

`g_<ix>_<iz>.binz` ground of a tile: `pos` f32x3 local to the tile corner (ix*256, 0, iz*256); `idx` u32; `kind` u8 per triangle; `nrm` i8x3 per vertex; `road` f32x2 per vertex: for asphalt/bridge = (signed metres across from the road's centre line, metres along it), 0 elsewhere.
  Markings, 6 mm proud: `mpos` f32x3 local, `midx` u32, `mcol` u8 per vertex (0 white, 1 yellow, 2 green bike lane, 3 red brick crossing, 4 blue).
  Kerbs are real (0.15 m, dropped at crossings and driveways), decks have thickness, barriers and columns (`kind` 8 / 3), sea walls drop into the bay. Water itself is not in here.
`water.json`: `{ polys: [[[x,z],...ring], ...] }` the bay, ocean and canals (holes = islands, given as separate rings with `hole:true`), `beach`: the shoreline polyline.
`skyvis.webp`: RGBA, 8 m per dot over the bounds: share of open sky (0..255) at 1, 8, 25 and 60 m above ground.
`aerial_<n>.webp`: the real aerial photograph (USGS, public domain), whole map in 1 picture of 4096 px plus 1 m/px tiles of 1024 px `aer_<ix>_<iz>.webp` for tiles with buildings.

`buildings.binz`: footprints, counter-clockwise seen from above (y up): `pts` f32x2, per building: `start` u32 (count n+1), `base` f32, `height` f32, `floors` u8, `type` u8, `seed` u16, `zone` u8, `roof` u8x3 (mean colour of the roof in the aerial photo), `tile` i16x2; per wall (same index as pts): `front` u8: 0 party wall/blocked, 1 side with a view, 2 faces a street, 3 faces the main street; `gap` f32: metres to the nearest building opposite. Building parts (towers on podiums) are separate buildings with their own base.
  meta.types: 0 deco_hotel, 1 med_revival, 2 mimo, 3 walkup (2-4 storey flats), 4 shopfront, 5 house, 6 villa, 7 condo_tower (balconies), 8 glass_tower (offices/curtain wall), 9 hotel_slab, 10 garage, 11 warehouse, 12 civic, 13 roof_canopy, 14 kiosk, 15 arena, 16 construction, 17 garden_wall (thin, 1.9 m). meta.names: { index: name } for landmarks.

`net.binz` lanes for cars, one direction each: `lp` f32x3 points (every ~4 m, less in bends), per lane: `ls` u32 start (n+1), `kind` u8 (0 lane, 1 turn through a junction), `speed` f32 m/s, `left`/`right` i32 neighbour lane going the same way (-1), `road` u16 street index, `cls` u8 (0 motorway,1 ramp,2 primary,3 secondary,4 residential,5 service), `width` f32; `ns` u32 (n+1) + `nx` u32 = the lanes that follow; `sig` i32 = signal group at its end (-1 none), `stop` u8 (1 = stop sign at its end), `yield` for turns: `ys` u32 (n+1) + `yx` u32 = lanes that must be clear.
  Signals: `sx` f32x3 junction centre, meta.signals = [{ groups:[ids], cycle:[[seconds,[green groups]],...] , offset }].
  Walks: `wp` f32x3 nodes, `we` u32x2 edges, `ww` f32 width, `wk` u8 (0 pavement, 1 crossing, 2 promenade/park path, 3 beach), `wsig` i32 signal group that must be RED for a crossing (-1 none).
`things.binz`: one table per sort, f32x6 rows `x,y,z,yaw,scale,seed`: `palm_coconut palm_royal palm_sabal palm_date oak seagrape fig bush hedge(scale=length) lamp_street lamp_deco lamp_highway signal (scale=arm length; seed=signal group) signal_ped sign_stop sign_street bench bin hydrant meter bollard busstop newsbox parked (seed=lane) cafe (tables) umbrella lounger lifeguard yacht boat ac_roof dumpster cone fence(scale=length) billboard planter flag pool`.

## Parts talk like this
* `ctx.ground.at(x,z,near)` heights and KIND; `ctx.solids` walls and posts; `ctx.movers` everything that moves; `ctx.focus` where the player is.
* `ctx.sys.cars`: `make(id, { paint, plate }) -> CarView` (see `cars/api.ts`: `.group`, `set(state)` with position, wheels, steer, lights, damage), `fleet` for traffic by the hundred (instanced).
* `ctx.sys.people`: `spawn(opts) -> PersonView` (see `people/api.ts`: position, yaw, clip, blend, look-at, ragdoll), hundreds at once, instanced.
* Events: `crash {x,y,z,v,by,with}`, `horn {x,z}`, `scare {x,z,r,why}`, `prop_down {type,x,y,z}`, `zone {id,name}`, `street {name}`, `camera {mode}`, `time {hour}`.
