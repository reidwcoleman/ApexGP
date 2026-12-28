# How the props are made
`palms.py`, `crowns.py` (broad trees), `trees.py` (big-leaved garden plants), `shrubs.py` (hedges, shrubs, climbers, grasses, beds; its pictures: `shrubpics.py`), `shoot.py`, `bake.py`, `street.py`, `deco.py`, `boats.py` run in Blender (through heavy.sh), each writes models to assets-src/biscayne/props/build; `leafpics.py` and `signs.py` paint pictures; `pack.py` writes what ships.
Order for plants: leafpics strips, shoot cards, leafpics pack, leafmips leaf, palms, crowns, stump, trees, pack geo bark, bake, pack far, leafmips far. `plants.py` (venv python) says where gardeners planted: garden.binz.

`place_tiles.py`, then `first_models.py`: always the last two steps (tables in squares, models and small pictures for the start), with `GEO_WORK=assets-src/biscayne/geo/w2/`. `onroad.py` counts in the uncut tables, before trees under bridges are left out.
