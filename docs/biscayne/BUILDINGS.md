# Buildings: how the city is made

`geo/buildings.binz` (footprints) -> `build/style.ts` `describe()` gives every house a character from its seed, type and streets; `build/landmarks.ts` lays the known places over it -> four levels:

| layer | made by | where | what |
|---|---|---|---|
| outline | baked: `tools/biscayne/facade/outline.mjs` -> `facade/outline.binz`, grown by `build/outline.ts` | everywhere, for ever, squares of 1024 m, 145,000 triangles | plain prisms on simplified footprints with setbacks, roofs and tower tops; one colour per side = mean of wall and glass; no picture is read; rows of windows and night glimmer are painted by `outline()` in `materials.ts` |
| walls | `mass.ts` | 256 m tiles within 520 m, tall towers up to 960 m (`REACH` in `sys/buildings.ts`) | flat walls, roofs, tower tops; the `far` material paints windows from the same bays and storeys the near fronts use; casts the shadows |
| relief | `fronts.ts` `ornaments()` | 256 m tiles within 430 m | ledges, balconies, awnings, signs, neon (with its lamps), parapets, roof gear |
| near | `fronts.ts` `fronts()` | 64 m cells within 125 m | holes, reveals, frames, rooms behind the glass, shops, porches, doors, pipes; replaces the other two |

* `city.ts` runs all of it without a browser (two workers in the game, Node in `tools/biscayne/facade/bench.mjs`). `sys/buildings.ts` streams, fades and registers walls (`b_i_j`), porch columns (`bp_i_j`) and lamps.
* A small texture (`Mats.state`, one dot per 64 m cell) tells the far and relief shaders which cells have their near fronts up: they slide back 40 cm while the near ones are dithered in, then stand down. Reflections see their own whole copy of the far mesh (layer `reflect`).
* **After a change to `buildings.binz`, to a style, a landmark or `mass.ts`**: `node tools/biscayne/facade/outline.mjs` (some seconds; `dry` only counts), or the skyline shows the old houses.
* **Coming and going** (`sys/buildings.ts`): `scan()` puts all levels in one line, by how much of their own reach is left; what is behind houses comes last. Two jobs a worker at most, put up under `flow.room()`. Relief and fronts wait for the walls of their tile. The blue of `Mats.state` = how far the walls have come: walls and outline are dithered by the same dice, so there is never a hole nor both. After a jump and before the first frame nothing fades. In the first seconds of play (`eng.fading` false) the crossfade materials are not ready: what comes stands at once, what goes waits; a mesh must never wear a `...Fade` material then, or the engine takes it off the stage. `lead` (seconds ahead) grows by itself where the workers are slow. Before the first frame only what is seen from the start is waited for. `buildings.tune(a, b, k)` changes the reach while the game runs.
* Shopping streets: `buildings.binz` carries `shop` per wall (made by `tools/biscayne/geo/correct.py`, which also puts single heights and kinds right; it runs at the end of `buildings.py`). In the code such a wall has `front` 4: flats, warehouses, garages and tower podiums get shops there (`shopBay`, `letBay`, `carGate`).
* The villa islands (zones 3, 4, 6, 7): `correct.py` makes villas of one or two storeys of all houses there; `describe()` gives them one of two manners by seed: white with glass, slabs that reach out and timber or coral between the panes, or Spanish with arches, tiles and iron. `gardenWall()` builds their walls and gates.
* Blind walls: `Run.art` = one of ten wall paintings (`paintWall`, whole wall, doors left out), always in Wynwood, now and then elsewhere; `ivy()` and pasted posters (`dress()`) on long blank ground floors. Pictures `m0..m11.webp`, drawn by `tools/biscayne/facade/murals.mjs`; the sign material shows them (mode 3, picture number in dat.z).
* Whatever is finer than a dot of the picture must turn into its mean or be drawn coarser: blinds, curtain folds, railing bars, letters (sharper mip, lower threshold), lit windows on the horizon (lit in blocks). A `hash()` only gets whole numbers, or it turns to noise from dot to dot.
* The programs of all materials are built while loading (`eng.warm` at the end of `init`).
* Four materials (`materials.ts`): `wall` (16 scanned surfaces, colour from the vertex, dirt by world place), `pane` (a room picture projected into the depth of the room, curtains, blinds, uneven panes), `sign` (letters, posters, glass and bar rails), `far`.
* Pictures are built by `tools/biscayne/facade/`: `textures.py`, `rooms.py` + `roomsheet.py` (Blender), `signs.py`.
* Looking in the whole game: `street.mjs name hour -- place,turn,up ...` (from a driver's eyes at the places of map.json); `even.sh` = frame times along real streets at 45 m/s. On bare ground: `look.sh name hour "'shopfront',3"` or cameras; `road.mjs x,z` gives cameras on the lanes; `perf.sh` cost with and without; `drive.sh` evenness at 55 m/s. In the page: `BB.ctx.sys.buildings.look(type|name, n)`, `.settled()`, `.missing(r)`.
* Add a landmark: a rule in `landmarks.ts` (by name or by place), with its own `peak(g, s)` for the top. Signs carry invented names only.
* Whatever a front puts on the pavement (tubs at entrances, planters along blank walls, bollards at gates) must be solid: `block()` in `build/fronts.ts` lays posts over its length. `bush()` = dark heart + round coat of the ivy picture, folded there and back (its rings and spokes must be even numbers, or the picture smears) + tufts; `small` on balconies.
* **Weather on walls** (`surface()` in `materials.ts`): fine runs from every edge (`tears`), walls painted over in patches below 4.6 m (`buff`), a slow change of tone; `neglect()` in `fronts.ts` says how much. `surface()` is not inside an `Fn`: no `.assign` in it.
* **Somebody at the window**: `rooms3` draws a standing figure 75 cm behind the glass in one room of ten and three shop bays of ten, behind curtains only as far as they let him through; only where a dot is under 12 cm.
* **Leaves** (`m10.webp`, `IVY`) come from `tools/biscayne/facade/ivy.py <old> <new>` (the old picture gives the outline). Afterwards `tools/biscayne/first.py`. The colour of the corners darkens them: `bush()` has a dark coat and lighter sprays; `wild` 0..1 = clipped or let go.
* Shop names go by place alone (steps of 3 m), so that neighbours never share one.

## Low houses (up to about eight storeys, `build/low_*.ts`)
Photographs say: the difference between a house in South Beach and a box is what has been *added* to it. `describe()` ends with `lowLook()` (`low_style.ts`): from seed and quarter it decides how poor the street is (`poor`, by zone) and from that machines, bars, storm shutters, awnings, painted foot, entrance, top of the wall. `style.low` is set only for low houses; towers never see any of this.

| file | what | drawn |
|---|---|---|
| `low_style.ts` | the decisions, soft corners, which windows go round a corner | everywhere |
| `low_walls.ts` | `lowWindow` (cooling machines with drips, folding shutters, bars), `lowSide` (rain pipes, meters, conduits, wires, split machines, dishes, vents, cracks, fallen plaster, spray, notices, bins), `lowOver` (awnings, iron stairs) | near; `lowOver` also in the middle distance |
| `low_front.ts` | `frontis` (five kinds of dressed middle over the door), `cornerWindow`, `crest` (steps or Spanish curve with tiles), `porchBits` (fans, lamps, balustrade) | near and middle distance, simpler there |
| `low_shops.ts` | `cloth` (awnings that sag, with tongues), crates of fruit, rails of shirts, card racks, vending and cash machines, tubs, barber's pole, washing machines, spray on shutters | near |
| `low_roof.ts` | tar edge, mended patches, roof lights, solar panels, conduits, aerials | near and middle distance |
| `low_kit.ts` | `tube`/`pipe`, `disc`, `ring`, `shelf` (round-ended ledge), `mark` (a picture of `low.webp`), `relief` | |

* **Pictures**: `low_textures.py` draws layers 16 (hand-thrown plaster), 17 (glass blocks), 18 (cast reliefs: `RELIEF` in `low_kit.ts`); `low_decals.py` draws `low.webp` and `low_decals.json` (mode 4 of the sign material: soft edges by dice). After either: `tools/biscayne/first.py`.
* **Windows round the corner**: `Run.ca` / `Run.cb` (start / end of a wall). Such a wall has `m = 0`; the opening in the first and last bay is pushed to the corner: ask `winAt()`, never `m + (i + .5) * bw`. The far shader does the same (`FACE.corner`, `cornerA`, `cornerB`), so nothing moves when the near front comes. Both walls must agree storey by storey, or there is a hole beside the glass.
* **Soft corners**: `Path.soft0/soft1/bend0/bend1`: the last 5.5 cm of a wall turn their normals towards the neighbour. `Path.wall()` does it by itself when it starts at 0 or ends at `L`.
* **Plaster is not a plane** (`swell` in `surface()`): noise of 2 m tilts it by up to 4 degrees; the scan of the first two layers counts 1.7 times.
* **Shadows of small things**: `Buf.mark(house + SMALL, ...)` begins a piece that casts a shadow only in the nearest of the four maps (`pieces()` in `sys/buildings.ts`). Before that Ocean Drive measured 1.4 ms dearer, after it no difference (noisy machine).
* **Solid and off the road**: whatever stands on the ground goes through `block()`. `node tools/biscayne/facade/onlane.mjs` lists what stands within 1.5 m of the middle of a lane; `... onlane.mjs 1.5 write` renews `low_tight.json` (houses with a lane right along the wall: nothing is put before them). Run it after a new build of the map.
* Boards on the pavement belong to props (`place.py`), do not add them here.

## Towers (Dec 26, `build/tower_*.ts`)
* **One question for every distance**: `tower_style.ts` gives each house over 27 m a look (`CONDO`, `OFFICE`; known names in `KNOWN`) = a pattern of bays counted from both ends of a wall (`b` balcony, `g` glass, `w` window, `s` plain wall, `m` louvres, `h` hole). `kindOf()` / `groups()` / `winOf()` are asked by the far mesh (`mass.ts towerWall`), the slabs (`slabs`) and the near fronts (`towerRow`), so a tower is the same house near and far. The look goes by place (steps of 74 m), so neighbours differ. Add a known house: one line in `KNOWN`.
* **Balconies far off are deep without triangles** (`FACE.balcony` in `materials.ts`): the line of sight is followed 1.5 m back from the wall to the slabs' edge (`rise`, `yo`), so looking up shows undersides, looking down shows floors; the sun lays each slab's shade on the wall (`fall`), only beyond 330 to 430 m, nearer the real slabs cast it. `sill` = 1 there means a solid rail.
* White tower walls use the `plain` layer (no scanned stains); `bare` gives it a third of the weather.
* **Garages with a tower on them** (`Building.up`, found in `city.ts above()`; `Style.podium`): glass hall on the street (`hall`: colonnade or stone piers, portal with a turning door, basins, hedges, car gate), decks behind one of four screens (`screen`), pool garden on the roof (`garden`).
* **Tops** (`towerTop`, eight sorts; `site` = crane and bare decks; `bowl` = the arena; `through` = the square hole and the rings of light): the far mesh carries them (`lite`: boxes only), the near front builds them again.
* **Roofs** take only their brightness from the aerial photograph (`roofTone`): it had seen pools and tennis courts, hence the turquoise plains.
* `tower_bridges.ts`: coloured light along the parapets of the port bridge and the MacArthur Causeway, one mesh, drawn only at night. Started from `sys/buildings.ts`: the dev server does not see a new file in `sys/` until it is started anew.
* Pictures through a free camera that stands inside a house show its frames and floating slabs from within: choose places on a street or over water.

## Garden walls and the foot of houses (Dec 26, night)
* **`build/garden_wall.ts`** (was in fronts.ts): plinth, shaft and coping with a dark joint between them; `shaft()` = a pillar through rings with eased corners (light goes round them); every field between pillars has its own tone; dirt at the foot and under the coping through the corners' values, few drips and cracks. By seed: cast coping with a drip edge or a saddle of barrel tiles stopped with mortar, lantern / globe / stone ball on the gate pillars (each with a foot), black or white iron, number plate, letter box, bell. Beyond 125 m the same outline out of boxes.
* **`foot()`** in `fronts.ts`: a hand's width of old mortar and dirt where wall and pavement meet, with a short drop below it, because some pavements lie up to 12 cm under a house's base (one in twenty).
* **Round corners**: the sill bends with the wall (a straight one sank into it), and the piers between their windows keep the colour of the wall (a pale oblong beside one window looked like a mistake).

## The Keys (Dec 27, `build/keys_*.ts`)
* **Zones `key_largo` and `overseas`** (`KEYZONE` = 17): `describe()` ends with `keysLook()` (`keys_look.ts`): stilt houses, ranch houses, trailers, roadside shops, works and boat sheds get a `Style.keys` and are drawn by `keys_home.ts` alone: `keysFar` (far mesh), `keysMid` (relief), `keysNear`. One `draw()` for all three, `q.l` = 0, 1, 2. What is seen against sky or light (posts, deck, roof, stairs) belongs to the far mesh, or it jumps. Larger houses (flats, church, school, shopping centre) stay with the old code, in pastel, without neon, with tin roofs.
* **The plan is the roof's outline**: a porch is cut out of it (`cutSide`), never added. A raised house keeps `LEGS` = 2.55 m free below; its walls in `ctx.solids` begin there (`sys/buildings.ts`), its posts are solid near by, it hides nothing (`horizon`).
* **Lapped boards, grooves, shingles, tin, rusty tin, blocks, planks** are not pictures: the upper three bits of a paint's layer (`SKIN`) name a pattern that `keys_skin.ts` works out from the place on the wall. No memory, sharp at any distance; the city (pattern 0) pays one comparison. Usable everywhere: `P(L.plain | SKIN.lap, colour)`.
* **Sign material**: mode 5 = wire against mosquitoes, mode 6 = lattice (uv = metres / 64).
* **Name boards**: 42 invented names on `m12.webp`, `m13.webp` (`tools/biscayne/facade/keys_boards.py`, then `first.py`); which one goes by place; `blender/props/keys.py` works out the same number (`no`) to put bait signs before bait shops: change both.
* How much a house is let go (`neg`): by quarters of 130 m, most round Sandspur Lane; the same formula in `keys.py`.
