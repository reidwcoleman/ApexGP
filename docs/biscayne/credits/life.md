# LIFE (traffic and people in the streets): where things come from

- `public/biscayne/life/gear.binz` (two dogs, rental scooter, longboard, umbrella): modelled for this game by `tools/biscayne/life/gear.py`. No outside material, no real brands.
- Lanes, signals, pavements, bus stops: from `public/biscayne/geo/*` (OpenStreetMap contributors, ODbL; see `geo.md`).
- Cars and people as models: see `cars.md` and `people.md`.
- `life/stage.binz`, `life/clips.binz` (food trucks, bicycle, stroller, tools and the movements for them): made for this game by `tools/biscayne/blender/life/*` and `tools/biscayne/life/clips.mjs`. Letters on the signs: open fonts (OFL), see `buildings.md`. All shop names are invented.
- Sounds `public/biscayne/audio/life_*.m4a`, cut and mixed by `tools/biscayne/audio/life.py`:
  - frogs, pigfrog, anhinga, crickets, osprey, killdeer, flicker, heli, prop, jet, boat, wail: U.S. National Park Service sound gallery (https://www.nps.gov/subjects/sound/gallery.htm), public domain; green treefrog recorded by Theresa Thom.
  - terrace: "Restaurant ambience" by stephan (pdsounds.org, via Wikimedia Commons), public domain.
  - talk_en, talk_es: short pieces of LibriVox readings, public domain (https://librivox.org): "The Parlor Car", "Excuse Me!", "Cuentos de la selva", "El jardin de los cerezos", "El pais del placer".
  - guitar, drill, blower, compressor, hum: computed in `life.py`. car_*: bars of this game's own radio stations.
