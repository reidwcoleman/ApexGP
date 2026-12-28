# The house where the game begins (Keys)
`src/biscayne/sys/house.ts`, `src/biscayne/house/*`, `tools/biscayne/blender/house/*`, `public/biscayne/house/*`. All measures in **`src/biscayne/house/layout.json`** (read by the game and by the Blender scripts).
Own frame: origin on the ground under the middle of the body = `at` (-2934.78, 1.30, 5769.57), yaw .624; local x = along the shore to the north-east (drive side), local z = inland (lane), -z = the bay. `H.world(x, y, z)` -> world `[x, y, z]`, `H.local(x, z)` -> `[x, z]`.
Floor of the room 2.75 m above the ground, porch to the bay with the outside stair down along the drive side; the truck stands beside the stair, nose to the water.

## Hooks (fixed; for START and others)
`const H = ctx.sys.house` (starts after all other parts; loads its pictures only within 900 m, throws them away beyond 1.5 km)
* **Walking**: the floors are in `play/floors.ts` under the name `house` (room `inside`, porch, stair as a ramp, dock, slab, lids under the roof). So `ctx.ground.at(x, z, near)` knows them.
* **Walls** `H.walls`, in `ctx.solids` as `house` (true y0, y1: walls, large furniture, railings), `house:lot` (what stands about; changes with `yard`), `house` posts (stilts, dock), `house:trees`.
* **Doors** are in `play/use.ts` as `house:front` (wooden door inward and torn screen door outward together) and `house:bath`. `H.doors` = `[{ id, x, y, z, yaw, open, now }]`, middle of the opening at floor level, yaw = looking out; writing `open` swings it.
* **Places** `H.spots.<name>` = `{ x, y, z, yaw }` where somebody stands and looks at the thing: `spawn bed couch fridge wardrobe lamp radio television sink table porch stair firepit truck dock letterbox`. `bed.lie` / `bed.seat` = hips of who lies there (yaw = from head to feet), `couch.sit` = hips of who sits, `couch.seat` = the floor under him; `truck` = middle of the parked truck and its yaw.
* `H.inside(x, y, z)` 0 outside .. 1 in the room; `H.roof(x, z)` = world height of the underside of the roof, 99 = open sky.
* `H.set(name, value)`, `H.get(name)`: `lamp` (bedside), `light` (ceiling bulb and bathroom), `bulb` (under the house), `television` (0 off, 1..4 stations), `fan` 0..1, `fridge` 0..1 (door), `wardrobe` 0..1, `radio` 0/1; upgrades 0/1: `paint`, `roof`, `porch`, `yard`. `H.lamp(on)` = both lights.
* What the player may do with all that, and its words, is in `play/home.ts` (START); the house only moves and lights things.
* **Light in a room** (`ROOM`, `roomNode` in gfx/light.ts): whatever stands in the house's box (people, his things) gets the room's light instead of the open sky; a material with `roomNode` (vec3 irradiance) brings its own baked light.
* **Blanket** (`S.sleep`, houseMaterial): while somebody lies in the bed the plaid rises over his legs; off again as he sits up. **Bulb under the house** comes on by itself at dusk, off in the morning.

## How it is made
* `fetch.py thumbs|tex|mod <names>` (Poly Haven, CC0) -> `pics.py` (17 pictures of 1024: 11 surfaces that repeat, 5 sheets with the skins of the furniture, one painted by us) -> `house.py -- 64` in Blender (6 s to build, 3 to 5 minutes for the light; `-- 0` = without light, for a look at shapes, but **do not leave that file behind**). `shell.py` = the house, `things.py` = in the room, `outside.py` = under it, lot, dock, far stand-in; `housebake.py` = light. Never call a module here like one in `blender/props` (`bake`, `pack`, `kit`): their folder comes first on the path.
* **Paint** is not a picture: the siding scan or bare wood lies under a colour, `wear` (a number at each corner: low boards, sun side, chance) decides where the grain lets it go. That is why `paint` = 1 can take it all back. Same for rust on tin (`roof`).
* **Light in the room** is counted once by Cycles for every corner (`aL`, `aK`: sky, four suns by their first bounce, ceiling and bathroom bulb, bed lamp, television) and mixed by the hour (`S.sun`, `S.bulb` ...). Only the direct sun through the windows is live (shadow maps), so patches of sun wander over the floor. Nothing in the engine's lamps lights the room itself; they are there for people. `H.lift` = how much brighter than in life the day in the room is (7).
* **Drawn by squares** (`cl` in the file -> `userData.parts`): 372,000 triangles in all, a view shows a third. Room and furniture only within 52 and 15 m, junk 110 m, all of it 230 m, then a stand-in of 1,470 triangles; nothing at all in memory beyond 1.5 km (85 MB when near).
* `house_look.mjs` = pictures in the house's own metres, `house_test.mjs` = floors and widths along the ways through it.
* The four stations are drawn in `house/tv.ts`, 12 pictures a second, only when somebody is near.
* **Files** (Dec 27): `house.binz` = what is seen from the road, `rooms.binz` = what is within the walls, fetched straight after the first picture; until then a dark box stands inside. After `house.py`: `node tools/biscayne/split.mjs house`, else the loader finds no rooms.
