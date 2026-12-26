# People and crowds
`src/biscayne/people/*` (drawing), `life/folk.ts` (what they do), `life/spots.ts` (where they stay), `tools/biscayne/people/*`, `public/biscayne/people/*` (16 MB at most).
* **A car comes** (`folk.ts foresee, inPath, danger, leap`): the car's way of the next 2.2 s is worked out once a frame, bent as it turns. Who stands in it looks up after .1 to .3 s (7 in 100, 22 with a phone, take .5 to 1 s), runs to the side with room, or throws himself aside (`PersonView.dive`, a ragdoll with the shoulders first) when running would take too long. While the car is still on the road people only get ready until it is 1.6 s away: it may be taking a bend.
* **Somebody is hurt** (`hurt`, `trouble`, `aftermath`): for 50 s nobody within 40 m films, waves or cheers. One helper kneels (clip `kneel`), one calls, others run off, call or crouch.
* **Across the pavement**: `share` 0..1 is where somebody walks between the measured edges of the way (`fit`), so a crowd fills its width. `walkerIn` leaves gaps and clumps; narrow pavements get fewer people.
* **Skirts** (`extras.py skirts`): the waist follows every top worn with one and hangs from spine and pelvis as those tops do; `person.ts` swings the hem, the number travels in the ragdoll's slot of the record while there is no ragdoll. In the far shader a skirt still uses all four bones.
* **Weights in `pack.mjs`**: rounding goes to the largest of the four, or a zero wraps to 255 and pulls a corner across the street.
* **`tidy.py`** after `build.py`: takes photographed neck chains out of colour, relief, gloss and masks. `rebuild.sh` runs it.
* **Bare torso** (`Sports_Male_01`) only fits its own shorts: others leave a gap at the belly.
* **Weights in the shader must add up to exactly 1**: positions are up to 100 m from the drawing origin, so .001 too much is 10 cm. That was the floating waistband.
* **Mended garments** (`build.py`): `mendback` closes the back of `Female_Adult_08`'s T-shirt (no cloth there under her long hair), `SHADE` takes photographed hair shadow off two shirts. New avatar with long hair: look at its top from behind with a short-haired head: `?only=people&yard=pieces&k=top&sex=f&clip=sit,kneel&yaw=2.8` (also `k=feet&alone&own`, `k=skirt`).
* **Ankles** (`pack.mjs ankle`): shoes get a dark inside, bare legs go five centimetres on into the shoe. Without them the pavement shows between the two as a pale ring.
* **Levels of detail** (`pack.mjs thin`): never `simplifySloppy` on clothes (holes from ten metres on); inner faces are thinned apart from the outside.
* **Coloured lamps**: `material.tameNode` (`gfx/light.ts`) pulls neon toward warm street light on skin and hair, least at the edge of a face.
* **Short hair**: `comb` in `material.ts` = strands from the crown down; only some hairs shine, and plain gloss is off for hair (`matt`).
