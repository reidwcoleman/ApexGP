# Props and plants
`src/biscayne/sys/props.ts`, `src/biscayne/props/*`, `tools/biscayne/blender/props/*`, `public/biscayne/props/*`.
* **Levels of a tree**: 0 (to 14 m) cards of 1.4 m with true-size leaves from `leaf2` (1024 dots a card); 1 (to 32 m) and 2 (to 58 m) larger cards of `leaf1` that carry *more, smaller* leaves, so a leaf keeps its size; then a picture from six sides (`far.webp`, 256 x 256 dots a side, shade baked in). Palms are real blades in all three levels (nothing cut out = much cheaper), picture from 100 m.
* **Cards are trimmed** to the leaves (`trees.py trim`): clear corners cost as much as leaves. A crown is built of separate masses (`crown_masses`), its heart is darkened (`dark`).
* **Vertex number `aC.w`** (layer): 0 palm blades, 1 far twigs and garden plants, 2..7 trunks, 8 near twigs, 9 date palm trunk.
* **Edges of leaves** (`mats.ts cover`): half covered is where a leaf ends, at every level of the picture (the share stays the same by itself, measured down to 32 dots); only a little noise. Smaller levels of the pictures hold black where they are clear: divide the colour by the alpha there. Cards seen from their edge lose whole leaves, not dots.
* **From level to level**: `TREE_SOFT` (5.5 % of the distance, both sides). The crowns must have the same outline or the change shows as a ghost: `trees.py` pulls larger cards inward, `bake.py` photographs broad trees at level 2 (the one the picture takes over from), palms at level 0.
* **Sheen** (`sheen`): leaves mirror .014, not .04, or lit cards turn grey-white.
* **Far pictures and the sun** (`sunAt` in gfx/light.ts): the picture that casts the shadow faces the sun, the one you see faces you, on the same trunk: asked in the usual way, half of every tree lay in its own shade with a ruler-straight edge. The shade is asked for on a plane facing the sun, 3 m before the tree.
* **Banyan** (`trees.py` roots): roots end inside a limb at the top and in the ground at the foot, and are drawn at every level.
* **Wine glasses** (`GLOW.glass` without mesh): only rims and glints are drawn, no share of dots.
* **Before the eye**: leaves nearer than 1.9 m, or within 1.25 m of the line from the eye to the car, are dithered away.
* **Wind** has its own clock (`clockNow`, `clockWas`): both must come from the same place or the joined frames smear every leaf.
* **Lawn** (`lawn.ts`): mown St Augustine, 3 to 5 cm. Reads the ground's own noise on the processor, so that no blade stands on the bare or sandy patches the ground shader paints. If `softMat` in ground/mats.ts changes its `bare`, `tuft` or `green`, change it here too.
* **What the map does not have** (sea oats, rope fences, camps on the beach, sacks, switch boxes, nets, little signs, wires): `place.py`. **Run it again after every new build of the map** (8 s); it keeps clear of lanes, houses and everything in things.binz.
* Making the files: leafpics strips, shoot cards, leafpics pack, palms, trees, street, pack geo bark, bake, pack far. `OUT=<folder>` writes elsewhere first, so that the running game never sees half a set.
