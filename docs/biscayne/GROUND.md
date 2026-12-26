# Ground and water
`src/biscayne/sys/ground.ts`, `sys/water.ts`, `src/biscayne/ground/*`, `tools/biscayne/ground/*`, `public/biscayne/ground/*`.

## For other builders
* `ctx.ground.at(x, z, near)` works as in ctx.ts for all full tiles (560 m around the focus). `ctx.sys.ground.settled()` = promise that everything round the focus stands (use it after a jump: `BB.cam(...); await BB.ctx.sys.ground.settled()`).
* `ctx.sys.ground.skid(id, x, y, z, dirx, dirz, width, strength)`: call every frame for each wheel (`id` = any number that is the wheel's own; x, y, z = where it touches). `strength` 0..1, 0 lifts the wheel. On sand, grass and soil it draws furrows by itself: there call it for rolling wheels too, with .5-1. 5000 pieces of .28 m for the whole world, gone after 100 s.
* `ctx.sys.water.heightAt(x, z)` height of the water now (bay chop, ocean swell, breaking waves): checked against the drawn surface. `ctx.sys.water.addWake(id, x, z, dirx, dirz, width, speed)` every frame while a boat moves (speed m/s, width of the hull).
* Boats under way: `ground/boats.ts` keeps seven boats of the props on the rounds of `boats.json` around the player, each with a wake.
* `ctx.sys.ground.kit` the pictures (surface arrays, noise, distance maps), `ctx.sys.ground.mats` the materials.
* Solid under the key `geo`: parapets, ramp walls, columns, and the quays (from -4 m to just under the edge: whoever is in the water cannot swim into the land; nothing stops a car from driving off).
* `shared.ts`: `ground.add` takes a ready search grid as last argument (`ground/grid.ts`).

## How it works
* The worker unpacks a tile, splits it by look (`road` asphalt, decks, lots; `hard` pavements, kerbs, walls, pavers, planks; `soft` grass, sand, soil, pools; `paint`; `decals`; `shade` = shadow casters: decks and columns only), makes the height grid and lays covers, patches and cracks on the triangles. One piece a frame goes up.
* `far.binz`: the whole city in 257 000 triangles (kerbs melted, tile borders kept corner for corner). Its corners fall away where a full tile stands (`state` texture). Both looks turn into the same `afar()` colour before 540 m, so the change is not seen. A plain copy is on `LAYER.reflect` for the car's mirrors.
* Distance maps (half a metre a dot, 4 x 4 tiles that wrap round): metres to the road's edge, to the lane's middle, to grass or sand, braking zones, turning lanes, direction of the street. Gutters, scoring lines, tyre paths, oil, kerb paint all come from them. Outside the 4 x 4 tiles they fade out.
* Surfaces: 12 scans at 1024 dots; two shifted copies mixed by a slow noise so that no tile shows; colours are ratios, the tone is set in `mats.ts`.
* `ground/sea.ts`: all waves, once for shaders and once for the processor. Keep both the same. The surf comes from the distance to the shoreline (`shore.json`), the sand and the water share `swash()`.
* Water colour = photograph (`water.webp`); clear shallows over sand at the ocean beach; small waves from a looping wave picture (`waves.ts`) at three sizes, what is too fine to see becomes roughness; skyline, lights and clouds are mirrored from the last frame (`FAR_MIRROR`), the engine does what is nearer than 160 m.

## Making the files again (after a change of the map)
`tools/biscayne/heavy.sh cpu assets-src/biscayne/venv/bin/python tools/biscayne/ground/maps.py` (lines, decals, shore, water, boats; needs the geo work files), `tools/biscayne/heavy.sh cpu node tools/biscayne/ground/far.mjs`, `.../textures.py` (needs `assets-src/biscayne/ground/tex`).

## Learned the hard way
* `polygonOffsetFactor` on paint and decals must stay near 0: a slope offset moves the depth by a dot's worth of road, and the contact shade then darkens every second dot of the paint (it looked like black mesh over the green lane). 4-13 mm of real height is enough.
* A webp with alpha 0 loses its colours: `water.webp` is written with alpha >= 3 and `exact=True`, else the bay is made of streaks.
* Water costs per dot: anisotropy of the wave picture is 2, waves finer than a dot are not looked up but counted as roughness, the sea bed deeper than 26 cm is not drawn. Beach from above: 5.8 ms -> 3.8 ms, channel 5.1 -> 3.3 (of which the engine's light is about 2.5).
* `blades: 1` in a `Look` (grass): wet it gets darker, never glossy, and holds no puddles.
## Streets that are used (Dec 26)
* **Road** (`roadMat`): every lane is laid in strips of its own tone (`strip`), trenches cut for pipes are long patches with a rim of tar (`cut`, `cutRim`: one 19 m cell in four per lane, none where turning lanes cross). A trench must differ in tone from the road, or only its rim shows and it looks like a drawn frame.
* **`leaves(T, much)`** lays fallen leaves and scraps of paper on road, pavement and grass within 19 m: thick in the gutter and against the kerb, few on the lanes. One cell lookup a dot.
* **Pavement**: slabs differ more, one in thirty was poured anew, black algae where it stays damp, spills, dirt along the joints. **Grass**: clumps of weeds; `props/lawn.ts` darkens its blades with the same noise.
* No new looks at pictures except one in the grass. Asking `T.noise` twice for the same thing costs twice: take a channel of one that is there.
* **Dec 26, noon**: no asphalt patch (decal 5) within 8 m of a place where the car is put down (`starts` in `worker.ts`, from `geo/map.json`). Patches are paler, with ragged edges and a tar rim that comes and goes. Paint wears thin (a share of the dots goes, the joined frames make a film of it) and more along the wheel tracks; it used to be cut at one height of the noise, which gave black holes.
