# Buildings: how the city is made

`geo/buildings.binz` (footprints) -> `build/style.ts` `describe()` gives every house a character from its seed, type and streets; `build/landmarks.ts` lays the known places over it -> three layers:

| layer | made by | where | what |
|---|---|---|---|
| far | `mass.ts` | everywhere, squares of 1024 m | flat walls, roofs, tower tops; the `far` material paints windows from the same bays and storeys the near fronts use; casts the shadows |
| relief | `fronts.ts` `ornaments()` | 256 m tiles within 430 m | ledges, balconies, awnings, signs, neon (with its lamps), parapets, roof gear |
| near | `fronts.ts` `fronts()` | 64 m cells within 125 m | holes, reveals, frames, rooms behind the glass, shops, porches, doors, pipes; replaces the other two |

* `city.ts` runs all of it without a browser (two workers in the game, Node in `tools/biscayne/facade/bench.mjs`). `sys/buildings.ts` streams, fades and registers walls (`b_i_j`), porch columns (`bp_i_j`) and lamps.
* A small texture (`Mats.state`, one dot per 64 m cell) tells the far and relief shaders which cells have their near fronts up: they slide back 40 cm while the near ones are dithered in, then stand down. Reflections see their own whole copy of the far mesh (layer `reflect`).
* Four materials (`materials.ts`): `wall` (16 scanned surfaces, colour from the vertex, dirt by world place), `pane` (a room picture projected into the depth of the room, curtains, blinds, uneven panes), `sign` (letters, posters, glass and bar rails), `far`.
* Pictures are built by `tools/biscayne/facade/`: `textures.py`, `rooms.py` + `roomsheet.py` (Blender), `signs.py`.
* Looking: `look.sh name hour "'shopfront',3"` or cameras; `road.mjs x,z` gives cameras on the lanes; `perf.sh` cost with and without; `drive.sh` evenness at 55 m/s. In the page: `BB.ctx.sys.buildings.look(type|name, n)`, `.settled()`, `.missing(r)`.
* Add a landmark: a rule in `landmarks.ts` (by name or by place), with its own `peak(g, s)` for the top. Signs carry invented names only.
