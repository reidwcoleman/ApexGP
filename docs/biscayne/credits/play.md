# Play: driving, cameras, sound, screens
* Physics (`play/sim.ts`, `play/hurt.ts`): grown from the owner's own Passo Nero.
* All sound is made by our own code: engines `src/biscayne/play/engine.worklet.js`, the rest `src/biscayne/play/sound.ts`; the files in `public/biscayne/audio/` (three original pieces of music, surf, gulls, voices of a terrace) by `tools/biscayne/audio/make.py`. No recordings, no samples, but for rain and thunder:
* Rain and thunder: cut, filtered, levelled and looped by `tools/biscayne/audio/weather.py` out of these recordings from Wikimedia Commons:
  - `rain_soft`: "Light Rain Distant Thunder July 5th 2016" by kvgarlic (freesound.org), CC0.
  - `rain_hard`: "Falling Rain SFX 1" by valvalion, CC BY 3.0 (two places of it laid over each other, one slowed down).
  - `rain_roof`: "Regen in de tent" by luc de bruijn, CC BY 3.0.
  - `thunder_0`, `thunder_1`, `thunder_3`: "rbh thunder storm" by RHumphries, CC BY 3.0.
  - `thunder_2`: "Nosferatu thunderclap" by Richard Humphries, CC BY 4.0.
  - `thunder_4`: "Thunderstorm after hot summer day, 3 of 4" by stephan, public domain.
  - `thunder_5`: "Distant storm in the city (5)" by Matucha, CC BY 3.0.
* Type: Barlow and Barlow Condensed by Jeremy Tribby, SIL Open Font License 1.1, through @fontsource.
* Map data on the radar and the big map: © OpenStreetMap contributors, ODbL (credited on the title screen). Aerial photograph on the big map: USGS / USDA NAIP, public domain (see geo.md), tinted.
