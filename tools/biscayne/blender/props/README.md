# How the props are made
`palms.py`, `crowns.py` (broad trees), `trees.py` (shrubs, hedges, beds), `shoot.py`, `bake.py`, `street.py`, `deco.py`, `boats.py` run in Blender (through heavy.sh), each writes models to assets-src/biscayne/props/build; `leafpics.py` and `signs.py` paint pictures; `pack.py` writes what ships.
Order for plants: leafpics strips, shoot cards, leafpics pack, palms, crowns, trees, pack geo bark, bake, pack far. `plants.py` (venv python) says where gardeners planted: garden.binz.
