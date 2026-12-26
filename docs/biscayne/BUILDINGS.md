# Buildings: how the city is made

`geo/buildings.binz` (footprints) -> `build/style.ts` `describe()` gives every house a character from its seed, type and streets; `build/landmarks.ts` lays the known places over it -> three layers:

| layer | made by | where | what |
|---|---|---|---|
| far | `mass.ts` | everywhere, squares of 1024 m | flat walls, roofs, tower tops; the `far` material paints windows from the same bays and storeys the near fronts use; casts the shadows |
| relief | `fronts.ts` `ornaments()` | 256 m tiles within 430 m | ledges, balconies, awnings, signs, neon (with its lamps), parapets, roof gear |
| near | `fronts.ts` `fronts()` | 64 m cells within 125 m | holes, reveals, frames, rooms behind the glass, shops, porches, doors, pipes; replaces the other two |

* `city.ts` runs all of it without a browser (two workers in the game, Node in `tools/biscayne/facade/bench.mjs`). `sys/buildings.ts` streams, fades and registers walls (`b_i_j`), porch columns (`bp_i_j`) and lamps.
* A small texture (`Mats.state`, one dot per 64 m cell) tells the far and relief shaders which cells have their near fronts up: they slide back 40 cm while the near ones are dithered in, then stand down. Reflections see their own whole copy of the far mesh (layer `reflect`).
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
