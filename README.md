# APEX GP

A Formula 1 racing game in the browser. Three.js + WebGL2, TypeScript, Vite.

**▶ Play: https://eplnewshub.com/play.html** (the site's front page, https://eplnewshub.com/, is Sports Hub: sports stories + live scores, from tools/news/fetch.mjs and ESPN) (desktop Chrome/Safari/Edge; keyboard or gamepad)

The site opens like a console: logo, the lit stage, press any button, who's playing, then a home screen with one row of tiles, the selected game's art filling the screen and activity cards under it. It's measured off real PS5 footage at 1280x720 (`--u` in `index.html`). The games are **Apex GP** (this racing game), **Boostball** (car soccer),
**Last Frame** (a bodycam shooter, online with friends or against bots), **Palmera** (an open-world city sandbox), **Wobble Mania** (a jelly-bean knockout party, online with friends), **Mogul** and **Tracksmith**, and only the game you pick is loaded: the racing game's loader, pictures and bundle
wait behind the picker (`src/boot.ts`); the others are pages of their own. Links with parameters, the test tools and the desktop build skip it. Coming back in the same tab goes straight home, `?pick` does too, and `?pick&boot` forces the startup. Settings can turn the startup off. `tools/pickertest.mjs <dir>` walks it with real keys.

Every push to `main` is built and deployed to GitHub Pages by `.github/workflows/pages.yml`.

**Almost everything is generated in code at startup** — the circuits, the cars and their liveries,
the parks, the weather, the engine note. The one exception is the people: drivers, mechanics and
fans are the Microsoft Rocketbox avatars and animations (MIT; `public/models/rocketbox/`, 13 MB,
about half of it loaded up front, the fans behind), dressed in team kit and posed in code.

```bash
npm install
npm run dev      # http://localhost:5190
npm run build    # production bundle in dist/
npm run check    # tsc --noEmit
```

## The game

- **Autodromo Nazionale Monza** — the real Temple of Speed, 5.793 km, built from a surveyed
  centreline (within ~4 m of the real track): the Rettifilo chicane, Curva Grande, Roggia, both
  Lesmos, the Serraglio under the old banking, Ascari and the Parabolica, in the Parco di Monza.
- **Every circuit open from the start** on the World Tour (`UNLOCK_ALL` in Career.ts; the 13 other
  circuits and the three scenic roads removed on 2026-11-10 were restored on 2026-11-26).
- **Nine real circuits**, each from a surveyed centreline, with real elevation, named corners,
  DRS zones and landmarks: Monza, Spa-Francorchamps (Eau Rouge), Silverstone (the Wing, Maggotts–
  Becketts), Suzuka (the figure-8 bridge, the Ferris wheel), Montréal (Wall of Champions, the
  Biosphère, the rowing basin, the skyline across the river), the Red Bull Ring (the Styrian Alps
  and the steel bull), Zandvoort (banked Hugenholtz and Arie Luyendijk, dunes, the North Sea and
  the orange army), Circuit of the Americas (the Turn 1 hill, the tower) and Interlagos (the bowl,
  the Senna S, São Paulo all around). Switching circuit rebuilds the world in-page — no reload.
- **Scenic roads** — three fictional road courses in places no Grand Prix goes, open from the start
  for quick races, time trials and simulated races (listed under the calendar on the Quick race tab;
  not career rounds):
  - **Circuito di Capo Serena** (4.8 km) — a clifftop road on a Mediterranean headland: the pit
    straight along the cliff edge with the sea 40 m below, the lighthouse hairpin on the cape, olive
    terraces, umbrella pines and cypresses, mountain-road switchbacks down from the ridge, a harbour
    village climbing the slope, sea stacks, yachts.
  - **Bergsee Ring** (4.5 km) — the floor of a glacial valley: the pit straight along a turquoise
    lake, a climb into the spruce on the moraine past a chapel, 2 500 m peaks with rock and snow on
    every side, a boathouse and jetty, two villages.
  - **Red Mesa Raceway** (5.7 km) — a high-desert speedway: a kilometre-long straight, a plunge into
    a dry wash, banded red sandstone buttes (one in the infield), a 270 m escarpment, hoodoos,
    junipers and sagebrush.
  Layouts are authored as straights and corners (`src/world/circuits/scenic.ts`, closed by
  CircuitGen); each place is built round wherever the lap lands (`src/world/env/venues/scenicLand.ts`:
  coast, lake and mesas as functions of the lap's own outline; sea cliffs, mesa walls and the wash
  are carved exactly over the smooth 32 m grid by `scenicCarve`), with its own ground in the terrain
  shader (`uScenic`: limestone faces, alpine rock/scree/snow line, sandstone strata), horizon
  (a new `mesa` kind in horizon.ts), stands (`scenicLayout.ts`), and scenery (`scenicScenery.ts`).
  `node tools/_scenicshots.mjs <out> serena,bergsee,redmesa [time] [quality] [views]` shoots each
  from the track, the air and hand-placed hero views.
  Rock (`venues/rocks.ts`): fractured boulders and blocks (a lumpy sphere cut along joint planes) in
  one stone shader — triplanar world-space noise, the kind's beds (limestone, granite, sandstone),
  crevices, lichen, desert varnish, soil round the foot, a grain bump, dark and glossy in the rain.
  Capo Serena's cliffs are built of big limestone blocks bedded into the 16 m terrain face, with
  fallen blocks along the waterline, outcrops on the top edge and clad sea stacks; Red Mesa's buttes
  and escarpment drop slabs and talus round their feet; Bergsee's shore is granite boulders. The
  terrain shader gives the rock faces relief (ledges at the beds, vertical joints and flutes) and
  paints Red Mesa's floor (red sand sheets, buff drifts, silt, desert pavement, crust, sagebrush).
- **Ground cover** (`src/world/env/venues/groundCover.ts`, High and up) — what stands up out of the
  ground near the camera: Red Mesa's sagebrush (each bush with its shade; the terrain paints them
  beyond 130 m), and on every other venue with open country tussocks of long grass, seed heads and
  wildflowers on the unmown meadow (tinted from the venue's meadow and straw: green and flowering
  at Bergsee, Styria and the Ardennes, summer-dry at Capo Serena). Crossed cards streamed in 48 m
  chunks round the camera (two built a frame, kept), shrinking into the ground at the ring's edge.
- **Heat haze** (`src/core/heatHaze.ts`) — on a hot, sunny, dry day the air over the asphalt wobbles
  far down the straights (stronger down a long lens), and every car's exhaust plume shimmers what is
  seen through it. After the TAA, High quality and up, ~0.3 ms. `node tools/_hazeshot.mjs`.
- **Physics: the track and the brakes** — the circuit rubbers in through a race (green at the start,
  washed by rain); the racing line grips best and the dust and marbles off it cost up to ~4.5 %.
  Carbon brakes have a temperature per corner: poor bite cold (under ~300 °C), fade past ~1 100 °C,
  their glow is that temperature. A wheel locked solid grinds a flat spot that thumps once a turn
  through the car and costs a little grip until the next set. The HUD's tyre widget shows each
  corner's brake temperature and flags a flat spot.
- **Physics: the air** — the weather's wind (with its gusts) acts on the car: a headwind is more drag
  and downforce, a tailwind into a braking zone less of both, and a crosswind pushes the car at its
  centre of pressure behind the CG (it weathervanes into the wind); the HUD's weather row shows the
  wind once it's over ~13 km/h and where it blows relative to the car. Downforce falls away with yaw
  — a sliding car loses its rear first, which is why a high-speed slide snaps — rises as the floor
  runs lower on its springs (ground effect) and stalls for a moment when the plank bottoms out over a
  bump at speed. On a windy day laps are ~1 s slower (`SEED=4 node tools/racetest.mjs 3 windy`).
- **Driver career** — the game's main mode, like the F1 games' My Driver: create a driver (name, nationality,
  number, helmet colours, skin and hair) and start in Formula 2 with one of three junior teams, or take over a
  current F1 driver's seat. The hub (Overview · Inbox · Standings · Driver · History) runs the life around the races:
  - **Ratings** — pace, racecraft, awareness, experience and focus (an overall from them) grow with what you do,
    harder the higher they get; teams weigh them with your reputation when they make offers.
  - **Team targets** every weekend (a finish for the car's level, beat the teammate, beat the rival, a home race…),
    paid in research points, team trust and ratings; shown on the race screen and scored on the results screen.
  - **Rival** — a driver a step ahead, head to head over the season; lead by four and a bigger one is picked.
  - **R&D** — the Car development tab spends the team's research points on aero, power unit, chassis and ERS. Your
    car is as fast as the team's car really is (a backmarker is down on power and downforce) plus the parts; the
    teammate gets them too, and every other team develops through the season on its own.
  - **Contracts** — offers in the last third of a season: sign, decline, or negotiate salary, length and status
    against the team's interest and patience.
  - **The driver market** — every winter drivers age, retire or get dropped, F2's best graduate into the open F1
    seats and rookies fill the rest; a silly-season message lists the moves.
  - **The paddock** — principal verdicts, press conferences, race headlines, events between rounds (sponsor days,
    simulator work, upgrade direction…) with visible trade-offs, milestones, a trophy cabinet and season history.
  The grid is swapped in place (`src/career/Series.ts` `applyGrid` writes the market and each team's development
  into the shared Team/Driver objects, so every entry and rig follows); state in `localStorage` `apexgp.drivercareer`
  (`src/career/DriverCareer.ts`, v1 saves migrate), hub, talks and wizard in `src/ui/CareerHub.ts`.
  `node tools/dcsim.mjs [rounds] [pos] [out] [--existing]` simulates seasons and shoots every screen;
  `node tools/dcflow.mjs` runs the real start → race → results → next round flow;
  `node tools/unlockflow.mjs` races the unlock chain for real (a slow attempt that leaves the next round locked,
  then a top-five one that opens it), `node tools/careermap.mjs` shoots the map in every state at 720p and 1080p.
- **Driver career season map** — the Career tab is the season as a world map, filling the hub: a pin per round,
  each **locked until the round before it is finished in the top 5** (the first is open). A finish outside the top
  5 (or a DNF) doesn't count: nothing is scored, the attempt is remembered ("Attempt 3 · best so far P7") and the
  results screen offers **Retry round**; a top-5 finish scores the round into the championship, the paddock and
  the ratings as before, and unlocks the next pin. Cleared pins carry the result ringed by its medal (gold = win,
  silver = podium, bronze = top 5), the next one pulses in the team colour, the rest wear a padlock; the route
  flown so far glows, the next leg draws itself. Click a pin (or ‹ ›) to glide to it: a card over the map shows
  the circuit, your result, what unlocks it, or — for the next round — the team's targets, the race distance and
  the call to action. The season's progress and a legend sit on the map, the paddock's latest message at its foot;
  Inbox, Standings, Driver and History stay as tabs. Without a career yet the tab shows the F2 season's map,
  locked but for round 1, and the way in (`DriverCareer.recordRound`, `CareerHub.ts` overview / `renderStart`).
- **Race distance** — 5 laps by default everywhere. Career races pick 5 / 10 / 15 / 20 / 30 laps (on the map's
  card or the race screen, kept with the career; saves from before default to 5), quick races 3 / 5 / 10 / 15 /
  20 / 30. Fuel is loaded for the distance (1.8 kg a lap + a reserve); under 10 laps (quick races, sprints) the AI never
  stops — not for weather, wear or damage; from 10 every car makes a mandatory stop (the team calls the player in
  before the last lap if they haven't boxed, and it can't be cancelled), the two-compound rule and the AI's planned stops, from 12 some two-stoppers, more of them the longer it gets.
  Career races take their weather and time of day from the circuit's climate (Sakhir and Yas at night, Spa and
  Interlagos changeable…), re-rolled after every race there; **Next round** on the results screen flies you
  straight on. **Quick race** keeps free laps and weather at any circuit your career has reached.
- **Garage first** — the boot builds only what the garage camera shows, at the circuit you race next (the career's
  next round, else the quick-race circuit you picked last): the track's data, the sky, your own garage alone
  (`buildGarageBox`: its interior, the lane in front of the door, and a haze across the lane at the pit wall,
  coloured like the air, in place of the world not yet built) and the two cars in it. The rest of the circuit then
  grows behind it a slice of main-thread work between garage frames (`Game.buildCore`, then `sceneryBuilder`,
  `env.adoptSteps`, `Game.completeWorld`): the trackside and the whole pit complex in a few steps each (the other
  garages, building, pit wall and every crew member, swapped in for the box and taking over its atlases), the rest
  of the field (several cars a frame when their liveries are cached), the skid marks and racing line, then
  terrain, woods, grandstands and crowds, the reflections re-captured a cube face a frame, the camera sight-line
  grid rasterised a few ms a frame — with a status chip in the garage. Every new piece is readied before it is
  shown (`src/world/prepare.ts` `ScenePrep`: its programs — the lit ones under each lighting set-up and the shadow
  pass's depth ones — queued a slice of objects per frame, its textures uploaded a few a frame, the driver's
  linking awaited behind a fence, each program's first-use queries asked in idle time; the slices grow when the
  garage's frames come slowly anyway, `frameClock`): `node tools/_bgtrace.mjs` (PORT env) lists the long frames and long tasks behind the garage
  with the WebGL calls in them, `tools/_bgprogs.mjs` the programs any of them linked in a draw. Starting a
  session sooner waits behind a short "Finishing" card. Picking another team before then moves the box to that team's garage; picking another circuit moves the garage there behind a
  short title card; no travel screen.
- **Fast boot** — the loading screen is painted before anything heavy runs (main.ts waits one frame before
  making the Game); the downloads and decodes (people, cached pixels, road scan, fonts) start on that frame and
  `buildWorld` awaits each only right before the step that needs it; the baked trees (~6 MB) and the fans' avatars
  only once the people are in (nothing the garage shows needs them; the landscape waits for the trees), the loading
  pictures one at a time ~3 s before their turn, and the highlights' production code (`career/clip/production.ts`)
  is a chunk of its own, imported once the garage is up. The ground textures' pixels are made off the
  main thread by two ground workers (`src/world/groundWorker.ts`, pure generators in `trackside/groundData.ts` and
  `env/textureData.ts`, byte-identical to the old main-thread code). Shaders are compiled with
  `compileAsync` (KHR_parallel_shader_compile: the driver's threads, never a blocked main thread): the world's
  garage-lit programs are queued before the cars are made, the landscape's (and the rest of the scene's in race
  light) before it is adopted, the race's in `warmUp` (with the soft smoke's scene and the sun shafts' passes, which
  only draw now and then). The podium's stage lights are the same set as the garage's work lights (two spots, one
  shadowed, two points: light counts are part of every program's key), so the ceremony draws the world with its
  garage-lit programs and only the stage's own few compile when a race ends; its fans are baked behind the garage
  (`prebakeFans`). Nothing the boot draws is left
  to be built on first use (each such program was a blocking compile + link, 0.1–0.6 s apiece on a cold D3D
  cache): the sky's programs (cloud noise and march, the dome, PMREM's filters: `env/skyPrewarm.ts`) and the post
  chain's (`Renderer.compilePasses`, a dry run of the chain) are queued the moment the boot starts, the particles'
  sky probe with the world, and the garage's first frame waits only for what it draws (`Game.compileSeen`: what
  the garage camera frames, and the floor mirror's own light set) — the rest of the garage's programs build
  behind it. `PORT=… node tools/_boottrace.mjs` (cold profile; `ALL=1 KEYS=1 USED=1 AFTER=1` for detail) lists every
  program and upload the boot still waits on and why, `tools/_bootshots.mjs <out>` shoots the boot's stages. three's per-program error check
  is off in production builds (`?shadercheck` turns it on). IndexedDB (`src/core/pixelCache.ts`) keeps, besides the
  liveries / fan atlas / leaf atlas, the ground pixels and each circuit's sight-line grid, so a returning player's
  boot and circuit switches skip them. Its key is a hash of what paints them (`pixelBuild` in vite.config.ts: the
  painters and everything they import, the avatars' and ground textures, the three.js version), not the build
  time, so a deploy that doesn't touch them keeps the cache. Downloads go in the order the build needs them: the
  garage's people (uniforms and faces), then the road scan and the baked trees, and only then the fans' avatars
  (`setPeopleRestGate`), which nothing waits for. The avatars' normal maps are 1024 wide and the fans-only
  avatars' colour and hair maps half size (−6 MB; `python3 tools/shrink_rocketbox.py` after a rebuild of them). Measure with `tools/loadbench.mjs`; `tools/_netsize.mjs`
  lists every download of a boot (`MBPS=40` throttles), `tools/_bootframes.mjs` the long frames of a boot and a
  race start with the game functions in each, `tools/_midcompile.mjs <track> <weather> <time>` any shader program
  built or first used after the race is under way (each one a stalled frame; it should print 0).
- **Backdrops in depth** — beyond the barriers the land recedes in layers like circuit footage: verge → parkland
  and fields → tree lines → hills → hazy horizon. The far countryside (beyond the 6 km square, painted, no trees)
  is wooded on steep ground first, a venue's own share of woodland and pasture (`TERRAIN_PALETTES` `forest` /
  `pasture`), hedged fields split by fences into different crops with tramlines and soil patches, deserts in
  gravel plains, sand sheets, wadis and vehicle tracks (terrain.ts); the Ardennes cut by deep wooded valleys
  (worldmap.ts). The horizon ring (horizon.ts) is lit per pixel: spurs and gullies, stands of trees, hedged
  pasture on the lower slopes (`fields`), rock, a broken snow line, the same clouds' shadows as the ground,
  a milkier foot on every range, tree lines with single crowns cut into their tops, standing on the real
  terrain. Lakes and the sea reflect the sky (not the env map's captured grandstands) and the far bank's line.
  Beyond the square the painted woods throw a shadow over the fields away from the sun, their canopy
  and the hillsides carry a per-pixel relief (spurs, folds, crowns) the 256 m mesh can't, mountains are a
  mosaic of dark forest and alpine pasture, country lanes run between the hedged fields, and hedges/lanes
  fade to their share of the pixel far off (no ruled-paper horizon). Far land and the horizon ring ease
  their haze beyond 5 km (`HAZE_EASE`, ∝ √distance; off at Interlagos, whose city is real geometry), so
  hills 10–50 km away read as layered silhouettes, each fold a step paler, instead of one pale band.
- **Living trees** — every tree is one of Poly Haven's scans (`env/treeproto.ts`, baked by `tools/bake_trees.mjs`).
  Near the circuit they are 3D: the scan's trunk and limbs, and hundreds of small leaf sprays — one per k-means cell
  of the scan's real leaves, lying in the cell's own plane along its own axis, textured with real sprays of that
  tree's leaves (separate near / far sprays so leaves keep their real size at every LOD) — so a crown has gaps, a
  ragged edge, branches inside and a dark interior; a fir's sprays are flat stretches of bough, so it reads as
  layered drooping tiers from below. Each spray also has an inner copy pulled toward the crown's core, turned and
  mirrored (two for a fir: `TREE_BUILD`), so a crown is several leaf layers deep and as full as the scan (3D crowns
  cover 0.8–1.0 of what the impostor frames of the full scan cover: `tools/treelod.mjs`), and every LOD keeps
  LOD0's trunk and limbs. The leaf atlas's alpha is coverage-preserving per cell and mip (`leafCover.ts`, worked
  out in a worker), so distant sprays keep their density without hashed-alpha speckle; leaves and bark get
  specular anti-aliasing (no sparkle in the rain). Three LODs (LOD2 also casts every near tree's shadow from a
  second, shadow-only BatchedMesh, thinning out leaf by leaf before it leaves the shadow range), then 8-view
  impostors of the full scan (conifers hand over sooner, ~52 m), colour-matched per prototype to LOD2
  (`IMP_GAIN`, `node tools/treelod.mjs calib`). Every change of detail (LOD, impostor) is decided on the CPU and
  played as a matched dissolve over 0.3 s, with 5 m of hysteresis; a camera cut just sets the new state — no tree
  swaps in a frame and none is left stippled near a boundary (`tools/treepop.mjs` counts them per camera;
  `tools/treeseq.mjs` shoots consecutive fixed-clock frames). Every distance is measured from the camera's look-ahead (the stretch its next half second of travel covers), so
  the trees the car is heading for are at full detail well before it reaches them, not as it passes. Beyond the
  shadow casters, the woods upwind shade the crowns (the ground's crown mask read toward the sun), so golden-hour
  forests don't glow behind shaded near trees. Wind is per vertex (`treematerial.ts`): trunks lean and swing (drag ∝ speed², bigger
  trees slower), gusts roll downwind through the woods, limbs swing at their own phase, leaves rock and flash;
  calm in fog, thrashing in a storm; impostors share the trunk sway. A car's wake (`feedCarWake`, fed from
  `Game`'s rigs) ruffles the verge grass, bushes and low branches it passes.
- **City skylines** — Melbourne's CBD and Southbank and downtown Montréal are built tower by tower
  (`Merge.tower` in `env/venues/montrealCity.ts`): podium, shaft (square or with its corners cut), maybe a
  setback, then a plant room, glazed crown or mast. `cityMaterial` counts storeys and bays from each building's own
  base (aWin = curtain, reflectivity, seed, base y): punched windows or curtain walls with spandrels and mullions,
  each pane its own interior and bend, shopfronts and the darker street canyon at the foot, coated glass mirroring
  more sky up high, the pattern fading to its average where it would alias.
- **Monza's own landmarks** (`env/venues/monzaScenery.ts`) — the Villa Reale at the park's southern end
  (Piermarini's corps de logis with its giant order and pediment, the wings round the cour d'honneur, cornices,
  attic, hipped grey roofs, the parterres and fountain behind; `cityMaterial`'s classical mode: aWin.x ≥ 1.5
  gives tall piano-nobile storeys and windows, no shopfronts) and Milan in 3D 13–15 km to the south-west
  (Unicredit and its spire, Solaria, the Diamond, Bosco Verticale, the Pirelli tower, CityLife's straight,
  twisting and curving towers, Torre Velasca, the Duomo and its spire, the city round them) in front of the
  horizon's painted sprawl. `tools/_monzalm.mjs` frames them.
- **Spa's own landmarks** (`env/venues/spaScenery.ts`, worldmap `ARDENNES_TOWNS`) — Francorchamps north-east of
  La Source and the hamlets of Burnenville and Ster: Belgian houses (grey rubble stone, whitewash, steep slate) in
  garden clearings (terrain `uTownYard` = 1: lawns, no painted roofs), each village with its stone church under a
  slate spire. Raidillon has gravel on the outside and the big covered stand at the top (2022); Les Combes gravel;
  the Ardennes forest is about three-quarters spruce.
- **Silverstone on a race weekend** (`env/venues/silverstoneScenery.ts`, placed by `planSilverstone` as landmark
  kinds `carpark` / `campsite` / `hangar` / `controlTower`) — instanced grass car parks out on the airfield (rows nose
  to nose, two-thirds full), campsites by the corners (ridge tents, cars, the odd motorhome), three WWII T2 hangars
  beside the Hangar Straight on whichever side has room, and the old watch office with its glazed control room.
- **Who advertises where** (`world/partners.ts`, research in `docs/F1_ADVERTISING.md`) — every circuit carries 20
  fictional brands combined the way the real ones are: 14 series partners at every race (a timekeeper, the VELTRA
  tyres, express freight, a 0.0 lager, champagne, an energy drink, an airline, a bank, cloud, an energy company, a
  luxury house, a crypto exchange, a cruise line, a laptop maker — each in the colour block of the kind of board that
  holds that contract) and 6 local partners sold by the promoter (the host's bank, telecom, beer, airline, tourism
  board, car maker…). Each race has a title partner that names it ("VELTRA GRAN PREMIO D'ITALIA", `EVENT.titled` in
  `event.ts`) following the 2026 calendar's pattern (the tyre maker at Monza and Silverstone, the laptop maker at
  Montréal and Spielberg, the cruise line at Austin and São Paulo, the energy company at Suzuka, cloud at the
  Hungaroring, champagne at Spa, the lager at Zandvoort, the airline at Albert Park, the national airlines in the
  Gulf; Mexico City has none, "presented by" the lager): its banner on the start gantry, the podium and the
  footbridges, its paint in the big first-corner run-offs, and the most contracts in the board runs. `setEvent`
  picks the circuit's roster; every board painter reads `roster()`: the trackside atlas (`ad0`…`ad19` + the series'
  own board; `adMixed` draws barrier runs by contract weight, the gantry alternates the title banner with the
  timekeeper, each generic footbridge face is one contract, stair towers carry local partners, tyre-wall belts the
  title partner / tyre maker / freight, the braking boards the title partner's strip, run-off decals its word mark),
  the grandstand fascias (`signage.ts`, local partners on every other board, repainted on a circuit switch), the
  pit building and podium, and the venue dressings. Word marks are drawn on canvas (`brands.ts`: weight, case,
  tracking, slant, stretch and one of 13 emblems). LED perimeter boards show a `LedReel` (`venues/ledReel.ts`):
  every venue's LED boards roll together through its partners (8 s a slide, the title partner every fourth),
  so a run belongs to one brand at a time. `tools/_brandshots.mjs <out> <track> [--atlases]` frames the gantry,
  the main straight and Turn 1 and dumps every board atlas.
- **Each Grand Prix's own boards** (`env/venues/venueAds.ts`, plans in `venueAdPlans.ts`) — on top of the
  paddock-wide wall paint, fence wraps and bridges, Albert Park, Mexico City, Sakhir and Yas Marina carry their
  race weekend's partners (`partners.ts`: the title partner's banner, the local lager, airline, telco, bank):
  LED perimeter boards along the foot of the main grandstands (self-lit),
  printed hoardings on posts round the backs of the run-offs (Melbourne's gravel traps, Mexico's and Sakhir's
  Turn 1, Yas's hairpin), the title banner across the top of every footbridge, big word marks painted on the
  Tilke run-offs (laid along the track, reading from the outside camera, worn by tyres), Mexico's rosa mexicano
  round the Foro Sol and Bahrain's serrated red-and-white. Yas Marina's stands sit under white sail canopies on
  raked masts (uplit after dark); Mexico City's Reforma towers (Torre Reforma, BBVA, Mayor, Chapultepec Uno,
  the Latinoamericana, the WTC, Mítikah) stand 5–10 km west at their real bearings; Sakhir is lined with light
  poles every ~50 m a side.
- **Race-weekend dressing** (`env/venues/dressKit.ts`, one `<venue>Dress.ts` each, dispatched by `venues/dress.ts`) —
  each venue's own boards laid out where the broadcast shows them rather than from the paddock-wide pool: a canvas
  atlas per venue (its partners from `partners.ts` and the event's own banners), rows of printed or LED hoardings on posts behind the barrier (clear of marshal posts, stands, fan banks,
  screens and footbridges; brands in contract runs), big braced boards at the ends of run-offs, a banner gantry
  over a straight (the generic arches keep clear: `VENUE_PROPS.keepClear` / `arches` in `trackside/structures.ts`),
  painted logos in the tarmac run-offs (only where it really is tarmac run-off) and the pit building's roof:
  Montréal's white canopy over the roof terrace with GRAND PRIX DU CANADA on its fascia and boards down the Casino
  straight; Spielberg's graphite roof blade sweeping up over the pit lane with its red leading edge and the energy
  drink's logos painted across the Niki Lauda, Remus and Schlossgold run-offs; Zandvoort's glazed Paddock Club
  pavilion under an orange fascia and the orange gantry into Tarzan; COTA's white Paddock Club blade with its fin
  screen and the court-sized logos in the Turn 1 run-off; Interlagos's big boards up the Subida dos Boxes and the
  painted S do Senna. Seat colours per venue (`VENUE_SEATS`).
- **Venue dressing for Monza, Spa, Silverstone, Suzuka and the Hungaroring** (`env/venues/*Dress.ts` on
  `venueDressKit.ts`, planned with the layout so trees and stands keep off, built with the scenery) — each venue's own
  footbridges where the real ones cross (`dressBridges.ts`; the trackside's automatic arches keep clear): Monza's
  Rettifilo bridge and the one before the Parabolica, Spa's bridge by the old pits on the run to Eau Rouge, the Kemmel
  bridge and the run toward Blanchimont, Silverstone's Wellington and Hangar Straight bridges, Suzuka's main-straight
  bridge, the yellow Dunlop arch and the back straight, the Hungaroring's back straight and Turn 12 run — enclosed box
  girders, open trusses or (Dunlop) an arch, one title sponsor across each face as the real ones are sold, stair
  towers wherever the stands and fans' banks leave room. Self-lit LED boards along the main grandstand walls. Spa's
  old pits stepping down the hill to Eau Rouge (fans on the roof rail, the old timekeepers' box at the top), the old
  National pits and the drivers' clubhouse at Woodcote at Silverstone, Suzuka's big boards round 130R, painted
  run-off logos at more corners (`trackside/markings.ts` `RUNOFF_LOGOS`). Its own banner atlas of the venue's
  partners: the title partner on the first bridge's face, the series' timekeeper, freight and lager on the others,
  the promoter's partners on the far faces and the old pits' fascias.
- **Trackside weathering** — props and printed surfaces carry a weathering class (`WEATHER` in
  `trackside/builder.ts`, the integer part of the roughness channel): concrete (patina, rain-run streaks, pour
  joints, lichen on top), painted steel (mottle, chips, rust runs), painted walls (rubber scuffs where cars
  touched, grime, section joints) and plastic (TecPro, tyre belts). Footbridges are Warren-truss spans on open
  steel stair towers; marshal posts are steel-framed shelters with their kit. Pit-building rooms read dim behind
  the glass by day and glow after dark. `tools/_spots.mjs` / `_posts.mjs` / `_ring.mjs` frame free-camera shots.
- **Pit buildings in each circuit's own materials** — `pitStyle` (pitlane/building.ts): trim, cladding, core,
  frame and glass tint per venue (Spa's and Mexico's dark grey, Sakhir's sandstone, Spielberg's graphite) and the
  top floor's shading: vertical fins (Monza, Yas), horizontal louvres on outriggers (Suzuka, Hungaroring,
  Melbourne, Zandvoort, Sakhir) or a flush curtain wall (Spa, Austin, Mexico, Montréal). The end elevations — what the
  long lens sees down the straight — wrap the curtain wall round the corner, carry the slab edges round as
  bands, a framed event board in the host's colours, a stair core rising past the roof, a glazed lobby under a
  canopy, a roller shutter and a louvred plant enclosure. Race control's glazing is raked outward under a deep
  overhang with aerials on top. Curtain-wall glass is coated (a tinted ~9 % reflection, Fresnel to a mirror at
  grazing) and every 1.5 m pane bends the reflection its own fraction of a degree. Team motorhomes are glazed
  full width in a team-colour frame with roof-terrace shades. Prints and boards carry a polygon offset (they
  z-fought into stripes down long lenses). Hospitality pavilions and the Suzuka hotel are real buildings
  (colonnade, set-back terrace, balconies and party walls, interior-mapped rooms lit at night) in the stands'
  archMaterial, which gained a RENDER class and roof-top laps, grime and rooflights. Village houses lay their
  windows out per house (bays, storeys, a door, sills, shutters, eaves shadow, gravel flat roofs, lit rooms at
  night). `tools/_bldg.mjs` frames the pit building (grid, TV long lens, ends, tower, paddock), `tools/_lm.mjs`
  every cluster of a mesh (landmarks, villages), `tools/_bench_bldg.mjs` their GPU cost (min of many frames).
- **Materials like footage** — surfaces keep to what real ones reflect: livery paint between ~2 % and ~75 %
  (a screen-pure red or white read as neon next to footage) under a lacquer softened by orange peel and dust,
  tyre rubber a charcoal ~2.5 % rather than a hole, white road and kerb paint ~60 % with a road film and rubber
  streaks on the ridden half of the kerb. The asphalt's polished chip tops are the high-pass of the scan's
  height (a raw threshold made glossy islands, a camouflage pattern against the sun); the racing line is laid
  in streaks, some stretches have relaid repair patches with sealed seams, painted run-off follows the grain and
  wears off the chip tops, gravel rakes wander.
  Road wear is baked per metre from the racing line and the AI's speed profile (`trackside/context.ts`
  `analyseWear`, so every circuit gets its own): rubber heaviest where the tyres work (braking, lateral
  load, traction), the loaded outside tyre's track darker, polished to a satin sheen in streaks (it catches
  a low sun; in the wet it sheds water and goes slick first); lock-up film into the braking zones;
  acceleration "elevens" out of the slow corners; marbles flung to the outside of the line from the apex
  on; dirt and stones dragged back onto the edge (and across the kerb) where the outside is grass or
  gravel; inside kerbs rubbered and scuffed hardest; a season of launch marks off every grid box. The
  session's own rubber (`uRaceRubber`) deepens all of it. The wet road takes the env map's light but not its colour (the
  env map is one spot's view: a red grandstand mirrored round the lap); the screen-space march supplies what is
  really beside the road. Carbon weave and paint flake within ~2 m of an onboard lens read as their average
  (the lens's defocus can't resolve them). `node tools/_matshots.mjs <out> <track> <weather> <time> [car|road|glare]`
  (PORT env) shoots frozen close-ups of the player's car, the road at several distances and the road into and
  away from the sun; `WXSET='{"wetness":0.7,"rain":0,"dryLine":0.8}'` sets a drying track.
  The aggregate fades by what its 16× anisotropic filter really averages (the footprint's short axis, not its
  long one), so the grain carries on down the road from a chase cam, under a quarter-mip LOD bias that keeps it
  from crawling; edge-line paint and kerbs show the surface under the coat (grain, pin-holes, a ragged edge, the
  dark joint where the kerb meets the road). `node tools/_roadalias.mjs <out> [track] [views]` (PORT env) measures
  road shimmer: frozen views rendered at 1× (turned a quarter pixel at a time) against a 2× reference.
- **Loading screens** — key art from the game itself (Yas at dusk, Spa in the rain, Suzuka at
  sunset…, `public/loading/`): the boot crossfades through them every 5 s (1.2 s fades) on pure CSS animations (they
  keep moving while a build step blocks the main thread), a circuit switch shows the destination's own. New ones: `node tools/keyart.mjs` then `python3 tools/steam_capsules.py loading`.
- **Race intros** — a directed broadcast opening (`src/game/IntroDirector.ts`, ~28 s, letterboxed,
  lower-third captions): the helicopter over the start/finish complex under the title card (round,
  circuit, laps, conditions, the layout drawing itself), the venue's signature (Eau Rouge, the Foro Sol,
  the Yas hotel, the Observation Tower, the Ferris wheel, Monza's banking bridge, the city skylines…),
  a crane past the main grandstand, a crane up the pit building onto the grid, a low shot skimming a
  kerb, the long lens down the grid in the heat haze, the pole sitter, then a match cut to your car and
  the drop into your race camera. Every move is chosen from candidates tested against the terrain and
  the Sightlines grid (never under the ground or in a building, subject in view); after dark the cars
  are filmed from behind (headlights) and the kerb shot is dropped. Cuts tell the motion blur. A
  restart gets the short orbit of your car. Enter / click skips. `node tools/introshot.mjs <track>`.
- **The garage** — your garage is the menu: your driver stands by the car in race suit with his
  helmet in his hand while the crew work on it with wrenches (hubs, front wing flaps, rear wing).
  Click a part (cockpit, front wing, front corner, sidepod, rear wing, floor) to fly the camera to it
  with a line about it; tune the set-up with hotspots on the car; your best moments play on the
  video wall behind it.
- **Team radio** — text calls from the engineer (damage, box this lap, rain, gaps) with a radio blip; no spoken voice.
- **Weather, different every race** — Random by default, and every session (a restart too) rolls a
  new sky and time of day, never the last race's: clear, light cloud, overcast, drizzle,
  rain, heavy rain, thunderstorm (forked lightning), sunny showers (with a rainbow), mist and fog,
  hazy heat (shimmer over the asphalt), windy, or changeable, at dawn, morning, midday, afternoon,
  golden hour, twilight (floodlit) or a night race (**Night race: On** in the race setup's Conditions — no
  floodlights at all: the moon, the city on the horizon and every car's modest headlights, which light
  the road ahead, flare head-on and catch the rain). The track gets wet and dries again, a dry line appears once the
  rain stops, spray and aquaplaning in standing water, the radar and your engineer warn you.
  The dry skies each read differently (`weatherLook` in env/presets.ts, the cloud march in env/skyClouds.ts):
  clear is a deep blue paling to a near-white horizon; at dawn and golden hour the low sky runs from the sun's
  orange through a pale cream to the blue above, never the mint or olive an RGB-only atmosphere makes of it (the
  sky LUT is folded back onto the daylight locus and its multiple scattering is lit by the sky, not the reddened
  beam: `toDaylightLocus` in atmosphere.ts); light cloud is separate sunlit cumulus — white flanks
  (multiple-scattering octaves), blue-grey bases lit by the sky, lit orange on the sun's side and lavender-grey
  in their own shade at golden hour — whose shadows are cast by the clouds that are drawn: the panorama's own
  density is integrated up the sun ray over a 24 km map round the camera (`bakeShadow` in skyClouds.ts, a strip a
  frame), read by the ground, every lit material and the horizon ring (`cloudShadowAmount` in lightShadows.ts),
  so a cumulus over the back straight has its shadow under it, displaced away from the sun; windy is the clean, saturated air behind a
  front, the cumulus dragged out and torn by the wind aloft (`uShear`), racing, and every pole flag flying
  straight out downwind (limp in a calm); hazy sun is a deep milky layer that swallows the far hills, with a
  pale luminous sky and a softened sun; overcast has no sun at all — flat, shadowless light under a soft grey
  deck that the camera meters up to a bright grey-white, with the soft lighter and darker patches of a
  stratocumulus underside and a brighter patch where the sun is hidden (the light diffused through the deck
  follows its thickness).
  Fog and mist are a ground layer under the haze (`aerialGround` in fog.ts: an analytic exponential anchored at the
  circuit's level, thicker in the hollows, drifting in banks): fog ~45 m deep with ~400 m visibility, the sun a pale
  disc through it at best and the murk glowing round it (a droplet phase function, shared with the sky dome), trees,
  stands and cars fading to grey silhouettes; morning mist shallow (~14 m) and bright under a pale blue sky (clean
  air above the inversion), ~600 m visibility, burning off through the session — the helicopter looks down
  through a sunlit sheen, the treetops stand out of it and it pools in the low ground of a hilly circuit. After
  dark the murk is lit by what shines into it: the cars' beams are a glowing wedge ahead and an oncoming car a
  ball of light (`aerialLamps`), and at twilight the air over the track glows under the floodlights and darkens
  away from them (`aerialFlood`, from the flood field) — both integrated along each view ray in fog.ts. The sun gets
  through what the layer's slant depth leaves (a high sun casts shadows in mist, a low one is gone); AO fades behind
  the fog; rain lights glow in it. A drying track starts with a line already cleared and dries unevenly: the line goes
  to dry, lighter asphalt with a ragged edge, the braking zones keep damp blotches, the stretches by the trees (the park
  mask's tree cover) stay wet, the open surface dries in patches; the wet half keeps a smooth sheen that fades as the
  film thins; spray comes only off the wettest parts, light, and next to none off the dry line. The rain itself
  changes with the rate (drizzle: fine, slow, faint streaks; a downpour: thick fast ones falling in wind-driven
  sheets), lightning lights the land by how dark it is and how close it struck (a flicker at noon, the circuit
  flooded white at night), and its thunder arrives ~3 s per kilometre later. Onboard lenses carry defocused,
  ragged drops that sit at low speed and are blown streaming off the glass flat out (the chase cameras stay dry).
  A downpour under a full deck is heavy: the camera doesn't meter the gloom back up to a bright day and its sky is
  held back to a dark, lumpy slate (`FILM.stormSky` / `stormExposure`), the murk greys instead of glowing, and darker
  rain curtains hang from the deck along the horizon, leaning with the wind and marching across it (`uCurtain` in
  sky.ts). In standing water a few rivers run across the road each lap — slanted bands of flowing, rippled water
  (visual only). Seen from above (helicopter, long lenses) a plume's puffs are drawn as trails smeared along their
  drift, not balls; water flung off the front tyres' tread streams back over them on the close onboards; a car's
  headlights light the rain only in their beams' low wedge; foliage keeps no ambient-occlusion pepper in the veil.
- **Race** — 20 cars, standing start with five red lights, 3/5/10/15/20/30 laps (5 by default), Dynamic AI (keeps pace
  with you, adjusts properly after each race) or four fixed levels, start
  from pole / midfield / the back, or **qualify** with a one-shot flying lap against the AI's times. **Time trial** — flying laps against your own best with a live delta.
- **Timing like the broadcast** — position tower with intervals, sectors in purple/green/yellow,
  fastest lap, DRS detection (within 1.0 s at the detection line), track limits delete the lap,
  race-engineer radio.
- **Car physics** — four-wheel model: per-tyre loads (weight, aero, longitudinal and lateral load
  transfer), combined-slip tyres with load sensitivity (wider, stiffer rears), wheel-spin dynamics so
  wheelspin and lock-ups come from the physics, downforce/drag with DRS, slipstream tow and dirty
  air, 8-speed seamless box, launch clutch, ERS overtake, gravity on slopes and banking, kerb chatter
  and kerb strikes (the wheel spikes, hops light for a few hundredths and the ramp shoves it back toward
  the track), grass and gravel, impulse-based contact with walls and cars, front-wing damage (a tough car:
  rubs, taps and wheel-banging under ~45 km/h are free, 7× tougher than the original tuning, and only a
  big hit (~80 km/h square on) bends the suspension), tyre wear.
  Past the peak the tyre curve falls away gently sideways but harder for a lock-up or wheelspin
  (`SLIDE_DROP_*`: a locked tyre keeps ~80 % of its peak, a sideways slide ~90 %, as ACC's tyres do).
  Tyre pressures as in ACC: the carcass soaks up the tread's heat over ~25 s and the gas follows it
  (ideal gas, hot targets ~27 / 25 psi front / rear), so pressures build over the first lap out of the
  blankets — under target the tyre is lazy and slippery, over target it is stiffer and pointier
  (`tyreCore`, `tyrePress`; a time-trial / qualifying lap starts with them up, as after an out-lap).
  Kerbs unseal the floor: a wheel on a kerb costs its axle downforce, a strike more for a moment
  (`KERB_AERO*`), and a strike leaves the wheel running light for most of a tenth — an exit kerb on
  the power takes grip off the rear.
  The chassis moves like a stiff F1 car (~2.5° of dive at 5 g, ~1.5° of roll, springs that settle with a
  little overshoot) over each circuit's own fixed road relief (`roadBump`: rougher braking zones, Austin
  and Montreal bumpier than Monza), which also drives the cameras' vibration (`roadVel`, `strike`).
  Each circuit runs its own aero package like the real teams (`AERO_TRIM` / `circuitSpec` in CarPhysics.ts:
  Monza's skinny wings 0.8 of the downforce and 0.7 of the drag (`AERO_DRAG`), Spa and Montréal low, the
  Hungaroring high). The car is calibrated against the speed traces of seven 2024 pole laps (OpenF1
  `car_data`: Monza, Suzuka, Silverstone, Hungaroring, Bahrain, Melbourne, Mexico): corner minimum speeds
  within ~5 % in the fast corners and ~2 % in the slow ones, the AI at its limit within ~±2 % of each pole
  (Suzuka 1:28.1 vs 1:28.2, Hungaroring 1:15.3 vs 1:15.2, Bahrain 1:29.0 vs 1:29.2), Monza's T1 337→84 km/h
  in 124 m (Brembo: 349→87 in 137 m).
  Validated with `tools/handling.mjs`: 0–100 km/h 2.2 s, 0–200 4.2 s, 0–300 10.8 s, 300→80 km/h in 63 m at
  6.4 g peak with ABS (68 m locked up without it), 2.1 g cornering at 100 km/h, 4.8 g at 200, ~6.5 g at 280, stable at full lock at any speed;
  trail-braking rotates the car ~1.4× more than coasting into the same turn, full throttle at a 2nd-gear apex
  spins it with no assists, as a real F1 car without traction control would (≈6° on Standard), an exit kerb on the power at 200 km/h kicks
  the yaw rate ~13°/s, and the wet table drops cornering grip to ~63 % on slicks / ~78 % on inters at half-wet.
  An AI flying lap of Monza is ~78.5 s dry (real pole ≈ 79 s), ~84 s on inters in a drizzle,
  ~88 s on wets in the rain.
- **Driving like the F1 games** — full steering input maps to the front tyres' peak-grip angle at
  the current speed; keyboard steering is yaw-rate assisted (release a key and the car straightens);
  countersteer opens up when the rear slides. Handling "Arcade" (Casual / Standard) is the full
  simulation on 13 % grippier tyres with a slide catcher of limited authority (`ARCADE_*` in
  CarPhysics.ts: the rear may slide ~6° freely, more is pulled back — less so on a wet or cold track)
  and turn-in help once the front tyres pass their peak, so weight transfer, trail-brake rotation,
  wheelspin on the exit, kerbs and the wet all come through while a keyboard can still hold it;
  "Simulation" removes the net. Traction control Medium lets the rear slide (more where grip is low). Assists: traction control Off/Medium/Full, ABS,
  stability, steering assist, braking assist (Medium by default: the car slows itself for the corners),
  racing line Off/Corners/Full (the dynamic green/yellow/red line), auto/manual gears, DRS assist —
  as presets (Casual / Standard / Expert) or one by one.
- **Races that are never the same** — driver form day to day, simulated qualifying, varied tyre
  strategies with undercuts and overcuts, good and bad launches, driver mistakes, rare mechanical
  failures and a virtual safety car after big crashes.
- **Broadcast highlights** — after each race the best moments (overtakes, lead changes, battles,
  crashes, the flag, the podium) are re-filmed offscreen from TV cameras and encoded as smooth 30 fps
  video with broadcast graphics, played on the garage video wall and in the Highlights tab.
- **Watch and rewatch** — simulate a race (pick the circuit, laps, weather, time, grid and more,
  or randomise everything) with an automatic TV director (calm 7–13 s shots, in real time at any sim speed) and 29 cameras
  (onboards, chase and long-lens chase, trackside towers, long lens, pit wall, heli, blimp, drone, tactical), change car and
  camera, up to 8× speed; replay your full race afterwards with a timeline, moments and any camera.
- **The big screens carry the world feed** (`game/ScreenFeed.ts`, `world/env/bigScreens.ts`) — every giant screen round
  the circuit shows the live race as the TV director cuts it (its own lens and `Director`, sharing the placed trackside
  cameras, 4–8 s shots: onboards, chase, long lenses, the heli, the leader, battles; your car when the feed is on it),
  under the broadcast graphics (the timing tower with the lap count, the driver's name as the feed moves to him, speed
  and gear on the onboards). One shared picture: the live scene drawn into a 384×216 HDR target at 12 Hz (8 Medium,
  15 Ultra; half that while the screens are small) only while some screen faces the main view in plain sight (frustum,
  viewing angle and the cameras' sight-line grid), without the post chain or a new shadow pass, the trees as impostors,
  no grass, rain streaks, particles or the main view's extras, cars at the LOD their size in the feed calls for; then
  exposed with the main view's exposure and tone curve and burned in with the graphics at the wall's 768×432 LEDs. The
  panels are LED walls: the picture per LED up close (round dies, RGB chips at arm's length, moiré in the hand-over to
  the average), the louvres' viewing angle (dark from above), held at a steady level against the grade by day and
  glowing after dark, a wet glossy face with beads and runs that smear the picture in the rain. Low quality keeps the
  event's holding graphic under the live timing. `__game.screenFeed` (`force`, `enabled`, `stats`) for dev.
- **2026 cars** — the new regulations' car: 280 / 375 mm tyres, a shorter nose on the front wing's
  mainplane, three-element front and rear wings whose flaps move (straight mode opens both on the
  straights), no beam wing, a narrower flatter floor with wheel-wake boards, bigger mirrors,
  lateral and endplate lights; baked ambient occlusion on every car. Tyres (`car/carTyres.ts`) squash
  under load from the physics: the contact patch goes flat and the sidewall bulges over it, at the
  bottom however the wheel has rolled. A new slick is matte with its wear-indicator dimples, a used one's
  running band polished to a satin sheen between grained, scrubbed shoulders; the fictional VELTRA
  sidewall (VX-18 slicks, TORRENTA rain tyres) carries moulded technical markings that show in the relief.
  The details a close lens finds:
  floor stays, inlet scoops on all four brake ducts, the rear flaps' actuator pod, a telemetry antenna
  ahead of the cockpit, the T-cam pod's lenses on a roll hoop ~1 m up (proud of the helmet by the
  rollover line's ~70 mm, so the T-cam looks down over the helmet's crown and the halo's ring), a
  slimmer halo pillar, a moulded headrest round the helmet and a black padded roll along the
  cockpit's rim, mirrors on stalks off the sidepods ~0.4 m ahead of the driver's eyes, toed in so
  his own rear tyre fills their inner third (their glass ray-traces the road, the own sidepods and
  tyres and up to four cars behind as boxes and cylinders, lit like the scene, over the env
  reflection: `makeMirrorMaterial` / `feedMirrors` in CarModel.ts — no second render), a helmet
  with a chin bar and a gloss-carbon rear spoiler whose livery is drawn per pixel from the shell's
  shape (`HELMET_GLSL`: one of six painters' designs per driver — stripe, arrows, crown cap, wave,
  twin stripes, split — with pinstripes, the number across the crown and the sponsor across the
  back, sharp 30 cm from the T-cam), and the driver's arms and gloved hands on the wheel (`car/carHands.ts`: one skinned mesh,
  upper arm / forearm / hand bones a side): palms cupped round the grips, fingers wrapped round their backs
  onto the shift paddles, thumbs on the face by the top buttons, so they sit on the grips at any lock;
  the elbows are a two-bone IK from the shoulders and the gauntlet bends at the wrist; race gloves with
  the team's colours, a sponsor patch, tonal stitching and a suede palm (sheen, a shared stitch/padding
  normal map, baked finger occlusion). The cockpit cameras keep them when the driver is hidden
  (`setDriverVisible(false, true)`). Carbon is anisotropic (each tow's sheen stretched across it, warp
  and weft at right angles, under the isotropic lacquer; it fades to the weave's average once a pixel
  spans a tow), plate edges (endplates, fences, fins, the wheel) shade rounded, and the front wing's
  first flaps carry a partner's wordmark read from the onboards. (No over-wheel deflectors: 2026
  dropped them for the wheel-wake boards.)
- **Two looks, one light** (`Renderer.broadcast`, set per camera in Game.updateMotionBlur): the cameras you drive
  with (chase, onboards) get the sim look — Assetto Corsa Competizione's clean, crisp HDR image: an ACES-fitted
  filmic curve, white balance to the light, saturated but natural colour, clean blacks, no grain, lens distortion
  or chromatic aberration, a hint of vignette, even sharpening, a restrained neutral bloom, a cockpit in shade but
  readable and sharp. The TV director, the trackside and aerial cameras and the replays keep the camera footage
  look below. On High/Ultra both get temporal anti-aliasing (`src/core/taa.ts`: Halton-jittered projection,
  depth + tracked-car reprojection, Catmull-Rom history, variance clipping; sparks pass through) in place of SMAA,
  so fences, kerb stripes, thin flaps and hashed-alpha foliage stop crawling.
- **Camera footage look** — camera + per-object motion blur like a film shutter (`src/core/motionBlur.ts`: a
  half-res velocity buffer from depth reprojection, tile/neighbour max and a McGuire-style reconstruction, so the
  grass, kerbs and barriers streak past while your own car and the cars racing alongside stay sharp, a car
  flashing past a fixed camera smears beyond its own outline, the halo never smears or is smeared into, and the
  frame's edges don't streak; long lenses get a faster shutter; the shutter opens up with speed, to 2.6× flat out;
  Settings → Motion blur Off / Subtle / Cinematic),
  a camera's auto exposure (`autoExposure.ts`: metered on the GPU, it opens up a beat late under a bridge or the
  trees and is briefly over-exposed coming back out, but leaves the grade alone in steady light; in sunshine a
  shading operator rides the iris shot by shot — `GradeEffect.setOperator`: each shot's settled level pulled part of
  the way to a standard key beyond a dead band, so a helicopter looking down into a golden-hour park's shade is
  exposed up instead of going brown-black, a normal frame is untouched and the cockpit lenses are left alone), sensor grain
  that follows the metered gain (all but clean on a sunny day, visible on a wet morning or at night), a lens:
  soft-knee bloom (no glow disc round a low sun), warm wide halation, soft lens-flare ghosts and veiling glare
  into the sun, mild barrel distortion + lateral CA on the wide lenses and footage-soft sharpening, a photographic grade layer
  over every weather and time of day (`FILM` in Environment.ts: a little under-exposed, colour pulled back, greens
  tamed toward olive, a warm yellow cast that is full in sunshine, eased off under cloud and gone in the blue hour,
  where footage is cool; a camera that meters a flat grey day almost back up so a wet sky goes near white, while a
  sunny frame keeps its dark shade; darker nights), a print stage after tone mapping (`FilmEffect` in Renderer.ts:
  a warm black floor that is crushed to black at night, colourless deepest shadows, a warm clip), warm halation
  round every bright light (the bloom), and a low sun's glow that builds over kilometres of air rather
  than veiling a car down a long lens. Inside the cockpit (cockpit, helmet, halo cam: `INSIDE_CAR`) the lens is exposed for
  the bright world outside: the car's own cockpit is shaded and defocused by distance (`OnboardEffect`, from
  depth + the car's box; lit LEDs keep their glow, sun glints in the lacquer don't), no rear-view mirror
  than veiling a car down a long lens. Onboard (cockpit, helmet, T-cam, nose, wheel) the lens is exposed for
  the bright world outside: the car's own cockpit is shaded and defocused by distance (`OnboardEffect` in
  onboard.ts, from depth + the car's box, blurred from both sides of its edge so the halo's outline is soft and
  the sky glows into it; lit LEDs keep their glow, sun glints in the lacquer don't, sunlit stretches of the
  halo, the rim and the gloves keep most of their light so the sun rakes across them), no rear-view mirror
  overlay (real onboard footage has none), and night races are lit by a faint moon only, so the headlights,
  rain lights and the lights round the track carry the picture. The cockpit eye sits low and back in the tub
  (`COCKPIT_EYE_*` in Cameras.ts) so the halo's hoop rides the top edge as in onboard footage; long lenses thin
  the haze (`aerialLens` in fog.ts) so telephoto shots stay contrasty; camera cuts reach the motion blur through
  `Cameras.cuts`. Engine/wind mixes are balanced against real V6 turbo-hybrid footage by band energy
  (`tools/audiocheck.mjs --bands`: cockpit ≈ 22 % < 150 Hz, 58 % 150–600 Hz, 16 % 600–2k, 3 % 2–6k). `node tools/_lookshots.mjs <out>` shoots the reference scenes;
  `node tools/_mbbench.mjs` times the blur pass.
- **Light at every focal length** — the screen-space AO (`AOEffect` in Renderer.ts, High) is a contact ring
  (0.9 m, 14 taps) plus a wide ring (3.5 m, 8 taps) for the rows under a grandstand roof, the back of a garage, a
  wall's foot; its distance fade scales with the lens's magnification, so a 7° TV lens keeps the cars' contact shade
  out to a kilometre. A long lens (under ~30°) centres the sun's view cascade on the followed car when that is
  further down the view than the cascade reaches (`FocusSunShadow.followLens`), so the trackside tower's 2° shots
  keep the field's, the barriers' and the stands' shadows. `tools/_rlab.mjs` shoots frozen A/B toggles across
  cameras, `tools/_meterprobe.mjs` prints each camera's metered key and operator gain, `tools/_abmin.mjs` times
  one toggle (ab.mjs with more alternations and each side's fastest run, for a GPU shared with other work).
- **Racing cameras** — 12 to drive with (C cycles them, Settings → Camera picks one: `CAMERA_ORDER`, the chase
  cameras and the forward-looking onboards; the long-lens chase, the drone, the rear-facing onboards, the helicopter,
  blimp, tactical map, trackside lenses and the TV director are for simulated races, spectating and replays, where
  every camera cycles — `ALL_CAMERAS`; an older save holding one of those falls back to the chase): chase / far / low
  chase a hand's width over the road (surge, brake pitch, look to the apex, glide between them; the horizon
  held all but level as in ACC — the G lean is what the horizon lock leaves, ≤1° by default),
  a long-lens chase (a camera car 30–45 m back on the circuit holding the car on a 6–9° lens, the field
  stacked behind it in a shallow focus; it cuts to a closer camera car when a bend comes between them),
  the chase drone, and onboards placed against the body's measured shape (`MOUNTS` in Cameras.ts, each
  with its own lens, bracket stiffness, housing flex, roll and corner look): the T-cam on the roll hoop
  (1.03 m up, tipped ~8° down, a ~95° lens: the helmet's crown inside the halo's ring at the bottom, the
  nose under the hoop between the front tyres, the mirrors at the sides),
  the broadcast halo cam low in the tub (the centre pillar splitting a wide picture), the cockpit eye,
  the helmet cam, the bonnet cam (ACC's: on the tub's centre line ahead of the halo pillar, the nose
  running away down the middle), the nose pod, the bumper cam over the front wing, the front-wheel cam, the sidepod,
  the rear-facing T-cam and rear sidepod; the helicopter, trackside, and a **TV director** for your own
  race that cuts every 3–8 s between long lenses, onboards and the chase cameras like the TikTok edits
  (`Cameras.view` is the shot on air). The helmet cam rides the driver's head, framed by the visor;
  every lens rides with the car vibrating like its mount (`CamShake` in Cameras.ts: noise-rung
  resonators — the head or bracket sway at 4–11 Hz, the structure's buzz at 11–22 Hz — driven by the
  speed, the road relief under the wheels, kerb ridges and strikes, the grass and contacts; calibrated
  against the reference onboards with `node tools/camshake.mjs`: the T-cam moves ≈0.5 % of the frame
  height per 30 fps frame on a straight at 300 km/h, ≈1 % on kerbs with sharper strike jolts; the
  cockpit eye, steadied by the driver's own gaze as in the sims, ≈0.3 % and ≈0.9 %), the
  cockpit eye thrown about by the G on a sprung neck (outward in corners, forward and down with a nod
  on the brakes, back into the seat on the power) behind a fixed 60° lens (the top of the 55–60° range the sims use on a monitor, so the mirrors' inner
  edges sit at the frame's edges as in the helmet-cam footage and the inside one swings in with the look
  into a corner; the
  other cameras' lenses widen with speed, mostly above 150 km/h),
  a live steering-wheel screen and shift lights in the onboards (a 1024-texel screen texture of its own,
  mipmapped and anisotropic, repainted at 15 Hz like a 2026 wheel's / ACC's dash: gear, speed, delta,
  lap and position, tyre temperatures, brake balance, battery and boost, aero mode, last lap; held at a
  constant brightness on the display whatever the grade's exposure (`SCREEN_GLOW`); kept sharp by the
  onboard defocus, untouched by the motion blur, and reprojected through the wheel's own turn by the TAA,
  its pixels flagged responsive so changing digits don't ghost), printed legends and position ticks on
  the face, LED lenses, knurled rotaries,
  and Camera tuning (FOV, dynamic FOV, chase distance / height, shake, look into corners, horizon
  lock). The cockpit view sits at the driver's eyes (halo hoop across the top, the pillar
  in the middle, front tyres at the sides, a full 2026 wheel with dome buttons, rotaries and paddles
  at the bottom); every onboard gets a tight fine-texel shadow cascade, and on High/Ultra the frame is
  upscaled to native resolution (bicubic + contrast-adaptive sharpening). The resolution governor steps in
  proportion to how far the frame rate is short (one step to about 58 fps, not several), each step resizes the
  internal buffers only (the canvas and the composer are left alone unless the window changes), and a race
  starts a step above the scale the last one settled on at that graphics level (`apexgp.dynscale` in the
  browser) rather than walking down from full resolution with a hitch per step.
  Slower machines: the first visit picks the graphics level from the GPU name, cores and memory
  (`src/core/deviceTier.ts`; an Apple-silicon Mac or a gaming card starts on Ultra, held there; an
  integrated or phone GPU starts on Medium or Low with Auto on; `?device=low|medium|high|strong` forces
  it). Settings › Graphics has Auto first; Auto steps down High → lean High → Medium → Low while the frame
  rate won't hold, each after the resolution floor. Low drops the motion blur, radial blur, colour fringe,
  heat haze, bloom, sun shafts and screen-space AO, redraws the far shadow cascade every other frame
  (`FocusSunShadow.farEvery`, also on Medium; the focus cascade round the car stays every frame), and
  swaps the other cars to their lighter models sooner (`CarView.lodScale`). The front and rear
  suspension links are live: they run from the chassis pickups to the upright clevises and follow
  the steering and the body's motion.
- **F1-game mechanics** — flashback (rewind up to 30 s, press R again to go further back, Enter to
  resume), tyre marks that build up through the race (and marbles: rubber the tyres scrub off in the corners
  gathers just outside the line, lap after lap), plank sparks wherever the floor is pressed onto the road
  (compressions like Eau Rouge, heavy braking, kerbs, a stray one flat out), pit stops where the crew really change the
  wheels, track-limit warnings and
  5-second penalties, DRS within a second, tow and dirty air, front-wing damage.
- **Tyres & pit stops** — Soft / Medium / Hard slicks plus Intermediates and full Wets, each with
  its own wet-track grip curve (slick/inter crossover ≈ damp, inter/wet ≈ standing water) and
  working temperature: tyres come out of the blankets at 80 °C, heat from sliding, cool on the
  straights and in the wet, lose grip out of their window and wear faster when overheated (the HUD
  colours them blue / green / yellow / red like the F1 game). Cars carry race fuel and get lighter
  lap by lap. The two-compound rule for dry races of 10+ laps (+30 s if you don't), pit assist: request
  a stop, the car drives the pit lane at the 80 km/h limiter, ~2.5 s stop in the team's box (new
  tyres, front wing fixed), ~20 s lost overall. The AI runs its own one-stop strategies and makes
  its own weather calls — some gamble, some box early.
- **AI** — K1999 racing line, friction-ellipse speed profile built at several grip levels (so it
  drives to the conditions: rain, cold or worn tyres), curvature-feedforward + Stanley steering
  capped at the grip limit, single file through chicanes, backs off (and gets buffeted) in dirty air.
- **Racecraft** — every car races the car ahead and behind it (`Race.battles()`: within 1.2 s / 1 s on
  the road, same lap), not just you. Followers sit in the tow down the straight and pull out when the run
  will carry them alongside before the braking point, to the inside of the next corner if there's a car's
  width there (`AIDriver.scan` finds the braking point and the corner's inside), round the outside if not,
  and switch sides once if the car ahead moves to cover them. Defenders make one move to the inside
  while the attacker is still behind (never into a car alongside) and hold it to the apex. Side by side,
  each car's path keeps a car's width from the other's (the inside car takes the apex, the outside car the
  long way round, nobody is pushed off the road); the car less than half alongside — or round the outside
  of a chicane — backs out; down the inside the attacker brakes late (now and then too late: a lock-up,
  running wide), and the car out-braked round the outside brakes early and cuts back behind it for the
  exit. Stricken cars (spun, stopped, crawling, retired) bring a local yellow — no racing near them, a
  lift, and every driver steers round on the side with more road or stops behind (no pile-ups); a car
  put back on the road after a moment rejoins at the edge, away from the line. Fights with you are fought
  a little harder (both cars find a touch of pace while they last). `node tools/racecraft.mjs [laps]`
  (`TRACK=`, `SEED=`) measures it: overtakes per lap, gaps in the pack, side-by-side time, contacts,
  offs and the lap-time spread. Dynamic difficulty now ranges to
  106% of the limit and moves ±2.5% during a race (`node tools/aipace.mjs [track]` shows where the
  AI's pace tops out).
- **AI that learns** (`src/sim/AILearning.ts`) — each AI driver learns every circuit corner by corner: new
  to a track they brake early and carry a little less speed, then each clean pass moves their braking point and
  corner speed toward the limit (back off after running wide or arriving too fast, push on with grip to spare,
  give it back if it didn't pay); someone — you too — quicker through a corner shows there's time there (the
  learning never slows anyone for your sake). Long fights push drivers past what they know (that's where mistakes come from). What they
  learn, and a slow development over the races they drive, is kept in localStorage (`apexgp.ailearn`), capped by
  the difficulty so the AI stays beatable.

## Palmera

**▶ https://reidwcoleman.github.io/ApexGP/palmera.html** (or the Palmera tile in the picker)

An original open-world sandbox set in Port Palmera, a made-up Florida-style coastal city: a palm-lined
beach strip of pastel hotels, a downtown of glass towers on the bay, a causeway bridge, a marina,
suburbs and the swampy edge of town. Everything is generated in code (no model or audio files).

- On foot: WASD + mouse, Shift sprint, Space jump, left click punch/shoot, right click aim, R reload, Q/E weapons.
- Cars: F to take any parked or traffic car, Space handbrake, H horn; six car types and a boat.
- A living city: traffic on a road graph that stops at lights, pedestrians who flee, day/night with lit windows.
- Wanted level: 1-5 stars, police cars and officers; break line of sight until the stars clear.
- Three jobs on the map (M), cash rewards, a minimap and synthesized engine, siren and gun sounds.

Built with Craft Anything (`~/Documents/Craft Anything/Palmera`), then moved here as `src/palmera/` +
`palmera.html`. Test hooks: `?test=foot`, `?test=drive`, `?selftest`, and `window.palmera`.

## Wobble Mania

**▶ https://reidwcoleman.github.io/ApexGP/marbles.html** — a knockout party show for 24 jelly beans
on wooden obstacle courses, solo against bots or online with friends. Everything is generated in
code (`src/marbles/`; no image, model or sound files). It took over Marble Mania's page, courses
and bots; the contestants are original bean characters, not marbles.

- **Worlds** (`biome.ts`, `env-biomes.ts`): every round is in a world of its own: candy, a
  tropical beach, a volcano, the arctic (with an aurora), a jungle, autumn woods, outer space,
  a haunted night under a big moon, neon synthwave, a desert, a candy sunset, a royal sky of
  castles, cherry blossom islands with tiered towers, a thunderstorm at sea (sea stacks, a
  lighthouse, lightning flickering on the horizon), a coral reef lagoon (coral towers, giant shells,
  sea arches) and a clockwork sunset (giant gears turning, brass towers). Each sets the sky (gradient, sun, moon, stars, aurora, a striped synthwave sun), the sea
  below (marbled paint, ocean, lava, ice, swamp, a neon grid, sand, cloud; `paintLakeFor`), the
  light, the fog, the scenery round the course, the course's tiles, rails and arches, the obstacles'
  colours and the toys on the islands. `ROUND_BIOME` says which round is in which.
- **The show**: six rounds dealt fresh every show from 39 (`POOL` / `dealShow` in `courses.ts`),
  and no two shows alike. Five rounds come from five of the seven kinds of game (obstacle race,
  outrun it, go-karts, vanishing floor, dodge it, team game, team ball game): the two kinds that
  sat out the last show are always in this one, and no kind comes twice, except that three shows
  in ten have a second (different) obstacle race, never straight after the first. Every kind has
  a bag of its rounds and the four finals have one too: a round drawn isn't seen again until
  every other one of its kind has been played, and nothing from the last show is in the next one
  (not a round, not the final, not the same five kinds). The bags are kept in `localStorage`, so
  a reload carries on where it left off. `tools/wobbledeal.mjs` deals 20,000 shows and checks
  all of that. The team and ball games come in the first three rounds, while there's a field to
  split, and a small field is never cut so hard that the final is two beans. A short wheel of round names lands on each one. Rounds are built ahead (`buildAhead` in `game.ts`): the next course, its
  bot paths and its shaders go up behind the results, and the first round of the next show behind
  the menu, so nothing waits on a build. Disposing a course keeps its materials, so the shader
  programs stay compiled for the next one.
- **No round is cut short**: a round plays to its own end (the places taken, the clock run out,
  the last ones standing), whether you're still in it or not. Once every person in it is through
  or out (you've qualified, or you're a ghost) ENTER settles the rest as it stands (`noWaiting` /
  `wrapUp`: the leaders take the places left, or the best of the standing survive); nothing does
  it for you, and never SPACE, which is the jump. Online it's the host's ENTER, once every person
  is done. SPACE or ENTER still skips the flyover and the results.
- **Moving fast** (`physics.ts`): a dive beats running and a dive out of a jump beats that (on the
  flat: run 9.25 m/s, jump 9.17, dive 11.2, jump + dive 12.9). The slide ends at running speed, not
  at a stop, and steers a little; jump pops you out of it with the speed kept (chained, about 15).
  Landing on a head bounces you off; mashing jump gets you up sooner after a knock.
- **Bots hold back for people** (`botEase` in `game.ts`, `ease` per difficulty in `ai-style.ts`): in
  a race one that gets away from the leading person eases off and stops diving; in the arenas it
  is a little slower, slower to react and makes mistakes. Insane has none of this.
- **The air** (`env-ambient.ts`): each world has its own specks round the camera: petals, snow,
  embers, bubbles, confetti, fireflies, sea spray.
  - **Party games** (`course-modes.ts`, `ai-modes.ts`, `modes.ts`), each in its own world:
    **Colour Call** (disco: a colour is called, every other tile drops), a pure function of the
    round's clock.
  - **Races** are platform courses (`course-gen.ts`): wide padded decks floating high over the
    paint, open edges (fall off and you're back at the last checkpoint), flat or climbing, joined
    by turns, ramps and short hops. Each course is a list of obstacle zones from a kit of 34 (pins,
    sweeping bars, hammers, door walls, rolling logs, seesaws, sliding bridges, spinning floors, an
    uphill belt, wrecking balls, axes, a kicker jump, a bounce pit, rocking planks, windmills,
    sliders, turnstiles, a bumper field with flippers, island hops, climbs, and in `obs-new.ts`
    fists punching out across an open deck, balls dropped from hoppers rolling down a hill at you,
    and padded gates swinging shut). Hop Scotch, Bonk Bay, Knock Knock, Whirligig, Bonk Alley,
    Wobble Walk, Sky Stairs, Jelly Junction, Punch Line, Rumble Hill, Lava Rush (an uphill race
    with lava flooding up the course behind the field: caught by it, or falling with your
    checkpoint already under it, and you're out; `GenSpec.lava`), Petal Pass, Tick Tock, Moon Run
    (low gravity all the way: `GenSpec.grav`) and Slip Rink (every floor is ice: `GenSpec.grip`);
    each in its own world, and
    every zone its own floor (`zonedFloor` in `shaders.ts`: tile colours and a pattern — tiles,
    stripes, spots or chevrons — looked up along the path, a striped band where it starts). A new
    course is one line in `GEN`.
  - **Each world's own obstacles** (`obs-world.ts`): ice rinks with crystal posts (arctic), fans
    blowing across the deck in gusts with streaks or petals (beach, blossom), laser gates that bob
    or rock and zap you over (neon), ghost platforms fading in and out over a drop (spooky), lava
    geysers that bubble then blast you up (volcano), quicksand pits (desert), river rapids washing
    you toward the open side (jungle), cannons firing balls across the deck (royal), pistons
    slamming down from gantries (clockwork), jelly that bounces you and gaps you need it for
    (candy, sunset), low-gravity islands with huge gaps (space), and the hill's rolling balls as
    pumpkins, snowballs or boulders. They run on `World.fields` (`physics.ts`): patches with their
    own gravity, grip, run speed and jump, or something that acts on whoever is in them; the bots
    read gravity and jump height along the course from them (`CourseAI.gk`/`jk`).
  - **The dressing** (`course-dress.ts`, scenery only): an inflatable arch in each zone's colour
    where it starts, big arrows on the outside of every turn, floating islands beside the course
    with giant inflatable toys (gumdrops, lollipops, donuts, beach balls, cupcakes, dice, presents,
    ice creams, stars; some turn and bob), and grandstands of instanced beans bouncing and waving.
    The survival and team arenas are ringed with grandstands and toy islands too (`dressArena`).
  - **Survival**: Bar Hop (hop the low bar, never into the high one; the bars speed up, reverse,
    and the plate's rings crumble), Tilt-a-Dish (a dish that tips further and further), Meltdown
    (`course-crumble.ts`, `ai-crumble.ts`: tiles that drop a moment after they're stood on, cheap
    `World.pads`, the host sending the drop times; one ice floe melting in from the edge with holes
    opening in it, the same on every screen; push the others in), Storm Deck (`course-storm.ts`: a
    raft in a thunderstorm; a ring of light marks each lightning strike before it blasts everyone
    near it overboard, more and faster as it goes, from a seeded schedule every browser shares).
    Their bots are in `ai-arena.ts`.
  - **Team** (`course-paintparty.ts`, `team.ts`, `ai-team.ts`): two or three teams on a big arena;
    every bean leaves a trail of its team's paint as it runs (a dive smears a wider stripe, a
    landing splats a blob), drawn from a fine paint map (25 cm texels, a channel per team) as glossy
    raised paint with blobby edges; after 75 s the team with the least floor goes home. Paint
    bombs drop in every few seconds (the same spots in every browser): run into one and it splashes
    your team's colour all round you. Online the host's floor (run-length coded) goes to everyone
    once a second, never over what a guest has just painted itself. Paint
    Party (a walled square, a turntable, bumpers) or Splat Ring (a round arena swept by one long
    bar that speeds up: hop it).
  - **Ball games** (`course-soccer.ts` builds the pitch from a `CupCfg`, `soccer.ts` runs the balls
    on the host, `CupBrain` in `ai-play.ts` plays them): two teams, half the field goes home.
    The camera always has the ball in the picture (`frameBall` in game.ts): it sits behind you on
    the line to the ball, mouse-look holds within about 43 degrees of it, and every frame the aim
    turns as little as it must to get the ball and you well inside the frame; when both won't go
    (the camera pinned to the glass right over you, the ball at the far end) the camera comes down
    behind your shoulder, and if they still won't, the ball wins. `tools/wobblesee.mjs --round
    beancup` plays two minutes with the camera left alone and swung round with the mouse and fails
    on a single frame without the ball (it was off 43% of the time before, 68% with the mouse).
    Bean Cup (soccer: goals, a second ball late on, golden goal), Big Push (one giant beach ball,
    no kicking, everyone shoves; push it over the other team's end line, the team piles in),
    Bean Hoops, and, out of the show since 2026-12-01 at the user's request (code kept),
    Over the Fence (eight small balls and a net down the middle with glass above it for the
    beans: a dive lobs a ball over; when the clock stops the yard with more balls in it goes
    home, level is sudden death) and Volley Folly (volleyball: one big floaty ball and a net;
    run under it and it comes up off your head, lower each time; JUMP or DIVE into it and it goes
    over, on a flight worked out to clear the net and land where you were heading; down in your
    yard is a point to them). Bean Bowl (football, rule `bowl`; out of the show since 2026-12-01 at
    the user's request, the code is kept): real football by the downs, on a
    gridiron with a line every five yards (a yard is half a metre: the field is a hundred of
    them), an end zone each and the uprights behind it. The side with the ball has four downs
    to make ten yards (`BowlDrive` in course-soccer.ts); make them and it's first down again,
    don't and the other side takes over where the ball lies. Every play both sides line up on
    the line of scrimmage in a formation (`CupPlay.lineup`: a quarterback, linemen, a running
    back, receivers split wide; across from them rushers, a cornerback on every receiver,
    linebackers and a safety), a play is called from the playbook (`PLAYS`: slants, four
    verticals, outs, curls, crossers, post and out; a dive and a sweep) and the ball's snapped.
    It's live until the bean with the ball is tackled (knocked over, wrapped up, or with a free
    defender on it for a third of a second), a pass hits the ground (incomplete), or it's a
    touchdown (7; tackled in your own end zone is a safety, 2). One forward pass a play, from
    behind the line; linemen can't catch it; a defender who gets to it misses it, knocks it
    down or now and then intercepts. Blocking is a rule too (`engage`): a defender with a
    blocker on it runs at a third of its speed until it sheds the block, which is what gives a
    quarterback time. Television's lines are drawn on the grass (blue: the line of scrimmage;
    yellow: the line to gain) with your route, or every receiver's if you're the quarterback.
    A person is the quarterback on pass plays (GRAB throws to the receiver in the middle of
    the screen, ringed in yellow, led along its route) and the running back on runs; otherwise
    a receiver, and the safety on defence. Bots (`CupBrain.bowl`) play their positions: the
    quarterback drops back, slides away from the rush, reads the receivers and throws to the
    most open one or tucks it and runs; linemen take the rusher across from them; receivers
    run their routes cut for cut; corners play man a beat behind every cut; linebackers play a
    zone and sometimes blitz; the safety stays deeper than the deepest receiver; once the ball
    is past the line the defence pursues and the offence blocks. The host runs it all and
    sends the drive in the `cup` packet; each browser puts its own beans on their marks; a
    guest's throw is a `pass` message and the announcer a `say`. No mystery boxes here. The
    round is two minutes of football: the clock stops at the whistle and starts again at the
    snap (`CupPlay.stopped`), so it runs about four minutes. Bot games: about 37 plays, half
    to 60% of passes complete, one to three touchdowns.
    And Bean Hoops (basketball, rule `hoops`): a wooden court with a
    hoop high at each end. Run into the ball to dribble it, DIVE into it to shoot: it's thrown at
    the hoop on an arc that drops into it, truer the closer you are and the more squarely you
    were heading at the hoop, and from outside the arc it's worth three. A jump up into it close
    in is a tip at the rim, facing the wrong way it's a clearance, and from the far end it's a
    long ball up the court. The rim is iron the ball comes off (it drops through the middle),
    the end wall is the backboard. A goal belongs to whoever on the scoring side touched the ball
    last (a keeper getting a hand to a shot hasn't scored an own goal), and after one everybody
    goes back to their own half for a kick-off. The ball is held inside the walls, the fence and
    the bumpers after the beans have touched it as well as after it has moved, and a bean eases
    it away rather than throwing it, so it never jumps on the screen. `tools/wobblecup.mjs`
    plays all five tick by tick and fails on a ball that jumps, lies dead, or leaves the pitch.
  - **Go-karts** (`kart-sim.ts`, `kart-race.ts`, `kart-track.ts`, `course-kart.ts`, a
    `KartLayout` per circuit in `kart-layout.ts`): two laps of Bean Bay GP (a figure of eight: the
    hairpin, the Big Bowl, the Hump, the Light Tunnel) or Sundae Speedway (quicker and more open:
    the banked Scoop, a crest that throws you in the air, the Candy Tunnel, the Sprinkles esses
    and the Cone hairpin). Hold SPACE or SHIFT to drift and let go for a boost. A kart that steps
    out when no drift was asked for is caught before it comes round (`KART.catchAt`: a turning
    force back into line and rear tyres that bite harder the further out they are), a barrier or
    another kart turns you half as hard as it used to, and a held drift is untouched.
    `tools/wobblekart.mjs` races a flat-out, full-lock keyboard driver against the bots and
    counts the spins (24 in six races before the catch, none after).
  - **Finals**: three, taken in turn from a shuffled bag (`FINALS`): Gate Crashers, the Crown Grand Prix (`crowngp`: a two-lap kart race on whichever circuit
    the show hasn't used, the first kart across the line takes the crown) and Crown Peak (the
    longest platform course, first to the top). Crown Keeper (hold the crown, `course-crown.ts`)
    was taken out of the show on 2026-12-01 at the user's request; its code is kept.
  - **Gate Crashers** (`course-gates.ts`, rule `gates` in `soccer.ts`). A round arena, and in its wall a gate for every bean left, in that bean's colour with
    its name over it (yours says YOUR GATE and its floor beats like a heart). Balls drop in: run
    into one to dribble it, DIVE into it to shoot, stand in front of your gate to keep it out. A
    ball through your gate costs a life (three each with six or fewer beans, two up to ten, sudden
    death above that; the board down the left shows the hearts); the last life gone, the gate slams
    shut and its bean is fired out of the arena. A second and third ball come in at 20 s and 44 s,
    every gate widens from 14 s on (and again each time someone goes), a bumper in the middle keeps
    the balls moving, and the last bean standing takes the crown. The balls are the host's like
    every ball game's; a gate is an angle round the ring, so the ball's side of it is a few lines
    in `CupPlay.hold`. Bots (`CupBrain.gates`) get between a ball and their gate first, and
    otherwise get behind the nearest ball and knock it at someone else's.
  - **Stars, ghosts and revives** (`stars.ts`, `ghost.ts`): stars are kept all through a show
    (never past it). In a race they lie along the risky lines; in every other round one pops up
    every 1.5 s where a bean was standing a moment ago. Knocked out, a person flies on as a ghost
    (`Ghosts`): it goes through everything and gets in nobody's way, the stick flies it, JUMP is a
    BOO, DIVE takes it to the next bean, and it picks up stars (for a ghost every round has the
    pop-up kind, so it can't hoover a race course). 100 stars is a revive (175 for the second,
    and that's the last one a show: `REVIVE` in ghost.ts). A ghost flies a little slower than it
    used to and has to get closer to a star to take it (`GHOST`): one hunting flat out earns
    about 50 a round, so a revive takes two rounds of haunting. With them in hand when you're knocked out you're SAVED BY YOUR STARS on the spot;
    otherwise the ghost earns them, and either way you're back in as a bean from the next round.
    Knocked out part way through a survival round or the final, you're a ghost in that round two
    seconds later. No revive in the final. Online each browser flies its own ghost and says where
    it is seven times a second (`ghost`), so friends see each other haunting the round; the host
    keeps the list of who's coming back (`revive` / `revived`) and puts them in the next round's
    field. `tools/wobbleghost.mjs` knocks you out of round one and follows the ghost, the stars
    and the revive through a show; `tools/wobblehaunt.mjs` does it with a host and a guest.
  - The old downhill chutes (Timber Tumble, Paint Mill, Rickety Ridge, Crown Summit) are out of the
    rotation but still built for the test links: `?round=N` indexes `DEFAULT_SHOW` in `courses.ts`.
    `?round=beancup` takes a round's name too. `?lineup=colourcall,bigpush` plays those rounds,
    in that order, as the show. `tools/wobblewatch.mjs` plays a round (or, with `--show`, a whole
    show from the menu) in real time and prints everything the console said.
  - Out of the show you fly on as a ghost (above), or start a new one. ENTER skips a round with
    no people left in it.
- **The beans** (`bean.ts`): party-game proportions (from what the genre's own developers describe:
  round "baked bean" bodies, low hips, stubby feet, big arms) with our own art — a chunky,
  bottom-heavy jelly body sitting low on stubby boots, thick arms with round mitts, big googly eyes on springs,
  eyebrows (up in a fright, down and in on a dive or a grab), 44 named outfits (a colour, one of
  20 patterns painted on a canvas — rainbow, camo, scales, a tuxedo front, overalls, gingham,
  leopard and pinstripes among them — and one of 23 hats and costume pieces: bunny or cat ears,
  dino spikes down the back, a shark fin, a chef's hat, a viking helmet, a halo, a unicorn horn,
  a bandana, a mohawk, flying goggles…) and random ones for the bots. **Skins** (2026-12-01): the
  menu's picker sits under your bean (‹ › steps through the ready-made outfits; CHANGE SKIN opens
  the locker, `ui.locker`): tabs for Outfits (every ready-made one, drawn as a little 3D bean by
  `Thumbs` in locker.ts, a small renderer of its own that does a few a frame and is let go when
  the screen closes), Colours (body, pattern, hat from `PALETTE`), Pattern and Hat (each shown on
  your own bean), SHUFFLE and DONE/ESC; the menu camera comes in and your bean turns round beside
  the panel. Your skin is saved as an outfit (`mm.skin`), sent to the party as yours, and every
  outfit that comes from storage or another browser goes through `cleanOutfit` first, so a bad
  one can never break a bean. `tools/wobbleskins.mjs` uses all of it like a person (desktop and
  phone); `tools/wobbleshots.mjs --out dir` screenshots every screen at a desktop and a phone size;
  `tools/wobbleglitch.mjs` plays every round to its end and fails on a NaN position, a physics
  blow-up, a bean under the world, a round that never ends, you stuck, or any page error. The body wobbles
  like jelly: a spring-driven shear in the vertex shader lags every change of speed and swings
  back, with the face and hat riding it; squash on landing, stretch on take-off, a waddling run
  timed to the speed over the ground. The arms and legs are simulated: each limb is three Verlet
  points with momentum and gravity, pulled toward the animated pose (firmly when the bean is in
  control, barely at all when it's knocked flying), on one skinned mesh per bean (world-space bone
  matrices: an attached skin cancels its own transform). Dust puffs on hard landings and dives,
  stars on a knock-down. Giant bean statues stand on the pegs out in the paint.
- **Physics** (`physics.ts`): a standing bean is two spheres (feet and head) on the course
  triangles and the analytic obstacles, and an upright capsule against the other beans. Running is
  a velocity controller relative to the ground under it (turntables carry you, conveyors fight you,
  roller beds fling you), faster downhill, losing grip past ~11° of tilt. Jump, dive (Shift: a
  lunge into a belly slide that bowls over whoever it hits) and grab (hold Shift: the nearest bean
  in front of you is on a short leash, `GRAB_LEN`, for up to four seconds: it can't run off, it's
  dragged wherever you go, and pulling against you drags you a little. You run at 62% while you
  hold, it at 30%. DIVE while holding throws it, 11 m/s and knocked over. Held, jump and dive only
  wriggle: `STRUGGLE` presses close together break free, with a hop away, the holder staggering,
  and a moment nobody can grab you again. Online the holder's game sends the held bean's owner
  where it is (`shove` kind `grab` with `by`), a `drop` when it lets go and a `throw`. Bots grab
  whoever's right in front of them now and then in the races and survival rounds (not the karts,
  jetpacks, team games or Colour Call), hold a second or two and sometimes throw; held, they
  mash, faster the better they are. `tools/wobblegrab.mjs` tests all of it on one screen,
  `tools/wobblegrabnet.mjs` between a host and a guest). A hammer, a sweeper, a bumper or a diving bean knocks you over: you become
  a rolling ball (I = 2/5·m·r², friction impulses at the contact) until you're slow enough on the
  ground to get up — slow measured against what it's lying on, so a turntable or a sweeper
  shoving it doesn't count, and up anyway a second past its time — then a moment it can't be
  knocked straight back over. 240 Hz substeps.
- **Controls**, the usual party-game layout: WASD run, Space jump, Ctrl dive (or C), Shift grab
  (hold, or E), the mouse turns the camera (click to lock the pointer, ESC lets go) and tilts it;
  a pad: left stick, A jump, X/Square or B dive, RT grab, right stick camera.
- **Mystery boxes** (`powers.ts`): rainbow "?" boxes in every round on foot. Run into one for a
  power-up: ZOOM (6 s: 1.42 times the running speed), SUPER JUMP (8 s: twice the height) or IRON
  BEAN (7 s: nothing knocks you over, and whoever you run into is bowled over). In a race they
  stand along the road every 52 m and come back 8 s after they're taken; in the arenas one pops
  up every six or seven seconds where a bean was standing a moment ago (three at most). Like the
  stars each browser has its own boxes (yours are for your bean; on the host, the bots' too), the
  power itself is three numbers on the bean (`pw`, `pwT`, `iron` in `physics.ts`), and which one
  a bean has on rides in two bits of its state packet so everyone sees the glow and an IRON BEAN
  is iron on every screen. A dive that bowls someone over is also worth 1.4 s of sprint.
  A bot with no power on goes for a box that's close by (in a race, only one that's ahead of
  it). `tools/wobblepower.mjs` checks that boxes appear, are picked up, and that each power does
  what it says.
- **Cheer**: G throws your arms up and bounces you for a couple of seconds; it rides in the state
  packet, so the friends you're playing with see it. A bonk of yours also gets a beat of slow
  motion when you're playing solo.
- **The show-off effects** (`fx-cool.ts`): a soft streak of light in its own colour behind any
  bean that's flying (a dive, a boost strip, a ZOOM, a long fall), a glowing shell round a bean
  with a power-up (bright at the edge, clear in the middle, flickering as it runs out) and a
  comic-book burst wherever a bean is knocked over. The bloom starts lower and runs brighter,
  the grade is punchier (vibrance 0.45, contrast 0.29) and the beans' rim light is stronger.
- **Bots that keep moving**: in Bar Hop (and, a little less, on the Tilt-a-Dish) a bot no longer
  keeps to one spot: every few seconds it's off round the plate to somewhere new, and it stops
  in good time for each bar (the hop is timed for a bean that's standing still). In Colour Call
  it strolls from tile to tile between calls instead of waiting where it stands. In Volley Folly the side slides across and up and back
  with the ball, everyone shuffles about their own spot, and two back up whoever's going for it.
  In Over the Fence a bot with no ball to go for runs to be under one that's coming down in its
  yard, or patrols. `tools/wobblemove.mjs` measures it: the share of the time a bot stands still
  went from 74% to 46% (Bar Hop), 75% to 5% (Volley Folly) and 39% to 1% (Over the Fence), with
  rounds as long and scores as close as before.
- **Party play** (`net.ts`): PLAY WITH FRIENDS opens a lobby with a 4-letter code and a COPY
  INVITE LINK button (`marbles.html?join=CODE` joins straight in); friends can also type the code under
  JOIN (up to 12 players, bots make up the 24). Peer to peer over WebRTC (PeerJS's broker only
  introduces the browsers). Each browser runs its own bean (no lag on your own jumps) and sends it
  30 times a second; the host runs the bots, the show's clock that every obstacle turns to (guests
  keep their world time on it), the places at the line, eliminations and the round changes. Remote
  beans are eased toward their latest state; a dive or grab on someone else's bean is sent to
  its owner. In the team and ball games everyone playing together is on the same team
  (`friendsTogether` in `game.ts`): the team that holds them all if there is one, otherwise as
  few teams as it takes, and nobody is left on a team on their own while there's a pair to make.
- **Courses** (`courses.ts`, one `course-*.ts` per round, `course-kit.ts`): a turtle path
  (straights and arcs with slope, width, walls and banking, all eased) swept into a bent-plank
  chute on trestles down into a sea of marbled paint; the same triangles are the physics. Split
  paths with a risky shortcut, switchbacks, cascades, spirals. Obstacles (`obstacles.ts`,
  `obs-*.ts`) are painted wood on analytic colliders whose pose is a function of time: pegs,
  bumpers, sweepers, hammers, turntables, sliders, door walls, kickers, windmills, turnstiles,
  roller beds, pinball flippers, axes, wrecking balls, rolling logs, boulders, seesaws, rocking
  planks, sliding bridges, a trampoline pit.
- **Bots** (`ai.ts`, `ai-course.ts`, `ai-plate.ts`): each course is read once (a racing line, a
  safe speed braked back from every bend, the jumps and their run-up). Ten times a second a bot
  plays the next 1.6 s ahead for a spread of lines and paces against every obstacle's future pose,
  the floor and the others. They jump at the lip of a gap and dive at the top of the jump, never
  dive on the run-up. On the plates they time hops against both bars. Skill scales pace, nerve,
  timing error, lapses and dives; the menu's BOTS setting (Easy, Normal, Hard, Insane) and a style
  per bot (Racer, Bruiser, Daredevil, Steady, Closer) are in `ai-style.ts`.
- **Looks**: padded play foam (`foamMaterial` in `shaders.ts`): puffed floor tiles in two tints
  with soft grooves, padded walls in big stripes, fat candy-striped inflatable tubes along every
  wall top, inflatable arches, candy-cane posts; each round has its own palette (`FOAM_THEMES`).
  Obstacles are glossy toy plastic with a soft rim light; foil confetti and paint splash crowns. The stage (`render.ts`, `env*.ts`, `post-*.ts`): cascaded sun
  shadows, a stylised sky, billboard cumulus, a glossy marbled-paint sea with a planar mirror, toy
  pegs, floating block islands and balloons; temporal AA that follows each bean's body, N8AO,
  bloom, a grade. Quality steps down on its own (`?gfx=high|medium|low` pins it, `?aa=smaa`).
- **Sound** (`audio.ts`), all synthesised: little formant voices (a "hup!" on a jump, a "hyah!"
  into a dive, an "oof" when knocked over, a falling "waaah", a cheer at the line; each bean its
  own pitch), rubbery footfalls, squashy bumps, floor tocks, bumper dings, splashes, a crowd, and
  music in a new key each round that builds as the race closes.
- **Testing**: `?round=N&auto=1&go=1[&cut=K]` jumps into a round with a bot driving you;
  `window.__marbles.ff(seconds)` runs the show ahead without drawing; `tools/marbleshots.mjs`
  captures camera views; `tools/marblebench.mjs` runs every round headless (`--diff` for the
  difficulty) and reports times, falls, skill ordering and AI cost. For party play, open two
  browser windows, HOST PARTY in one and JOIN with its code in the other.

## Controls

| | Keyboard | Gamepad |
|---|---|---|
| Throttle / brake | ↑ / ↓ (W / S) | RT / LT |
| Steer | ← → (A / D) | left stick |
| DRS (in a zone, when enabled) | Space | Y / △ |
| ERS overtake (hold) | Left Shift or F | A / ✕ |
| Gear up / down (manual gearbox) | E / Q | RB / LB |
| Change camera | C | D-pad up |
| Look back | B | click a stick |
| Box this lap (pit stop, auto pit lane) | I | D-pad down |
| Flashback (rewind; ← → scrub, Enter resume) | R | View / Share |
| Pause (also: reset car to track) | Esc / P | Menu / Options |

Menus: arrows + Enter, or the mouse. Enter twice from the title starts a race.

Steering wheels and pedals (any USB wheel the browser exposes as a gamepad, pedals on the same or a separate
device): Settings → Controls → Wheel and pedals binds and calibrates them by moving them (inverted and
combined-axis pedals included), with the wheel's rotation (mapped 1:1 onto the car's ±180° lock), steering
and brake linearity, pedal deadzone and live meters. Pads get deadzone, linearity, an adaptive (1€) steering
filter, speed sensitivity and force-feedback-style vibration (kerbs, gravel, lock-ups, wheelspin, impacts;
impulse triggers on Xbox pads in Chrome / Edge).

## Layout

```
src/
  world/   CircuitGen (layout → curvature → closed centreline), Circuits, Track (surfaces,
           kerbs, barriers, racing line), TrackMesh (road, kerbs, runoff, barriers, gantry),
           Environment (sky, sun, sea, terrain, vegetation, grandstands, pit building)
  car/     CarModel — the procedural car, liveries, LODs
  sim/     CarPhysics, RacingProfile, AIDriver
  race/    Race (session, timing, DRS, contact), Teams, Engineer (radio)
  game/    Game (states + loop), CarView, Cameras
  fx/      Particles (tyre smoke, dust, sparks, plank sparks), CarEffects (per-car fx from the physics),
           Spray (rain plumes: compact at the tyres, fading in and spreading into a hanging trail — taller,
           wider and longer-lived on a flooded track — lit by the whole sky dome, a little under the haze;
           soft puffs fade by how much of their ball lies in front of a surface, and the half-res layer is
           upsampled depth-aware so cars in spray keep clean outlines), SkidMarks (rubber, offs, braking
           film, marbles)
  ui/      HUD, Menu, design tokens
  core/    Renderer (post chain: N8AO, TAA, motion blur, onboard lens, bloom, speed blur + CA, grade + auto exposure,
           PBR Neutral / ACES-fit by look, film print + grain, SMAA below High, lens + sharpen;
           adaptive resolution that never trusts Apple's GPU timer), Input, Audio
  people/  Humans (bodies, clothing shader, faces, props), Crowd (GPU-skinned instanced fans),
           drivers, poses
  career/  Career (progress, upgrades, set-up), Highlights (recorded race moments, IndexedDB)
  dev/     dev pages for each module (car, track, world, audio, hud, people, crowd, drivers)
tools/     shot.mjs (headless screenshots), simtest.mjs (headless 20-car race), trackplot
```

Regression checks (all headless, no browser):
- `node tools/handling.mjs` — acceleration, top speed, braking, step steer, full lock, power oversteer.
- `node tools/controlstest.mjs` — the control layer: wheel / pedal mapping and binding, the pad filter, device
  switching with a stubbed Gamepad API, rumble.
- `node tools/kbbot.mjs 2` — a simulated keyboard player (binary keys, reaction delay) drives laps
  on each assist preset through the real control layer; reports off-tracks and spins (`GAME=1` uses the
  game's own presets, `PAD=1` an analog stick, `WET=0.6` a wet track, `TRACK=<id>` another circuit).
- `node tools/simtest.mjs 20 3` / `node tools/racetest.mjs 3 [weather]` — 20 AI cars racing: lap
  times, wall hits, off-tracks, penalties, weather and tyre calls, classification
  (`SEED=6 node tools/racetest.mjs 8 changeable` brings rain mid-race).
- `node tools/racenet.mjs [port] [seconds] [full]` — online races (src/online): two headless browsers, one
  opens a room, the other joins by invite link; checks the lights go out together and both screens agree
  where every car is (`full`: autopilot to the flag, results on both, then a rematch; `LAPS=1` for speed).
  Needs the no-HMR server on that port.
- `node tools/camshake.mjs [track]` — how much each car-mounted camera vibrates per frame (% of the frame height) on straights, kerbs and the grass over an AI lap.
- `PORT=… node tools/_studiocam.mjs <out> 'name=px,py,pz/dx,dy,dz/fov[/&query]' …` — onboard lens framings on the studio car (car frame, e.g. the T-cam mount); `PORT=… [SKIP=s N=k] node tools/_mirrorprobe.mjs <out> [weather] [time]` — a live race with the cockpit lens swung onto each rear-view mirror (14°), and where the cars behind are.
- `node tools/diag.mjs 2 rain wet` — one AI car: lap times, tyre temperatures, grip, wear, fuel.
- `node tools/limits.mjs 3` — where AI cars run wide in a race.

In the browser (dev server on :5191, `npx vite --config vite.stable.config.mjs`):
- `node tools/bench.mjs [track]` — GPU cost per post pass / scenery group / cars (steady throughput timing; `DPR=2` for Retina).
- `node tools/ab.mjs <track> "<on js>" "<off js>"` — alternating A/B frame timing of one change (use it when another app loads the GPU).
- `node tools/bootwarm.mjs [track]` / `node tools/pixcheck.mjs` — cold vs warm boot steps + a CPU profile / the image cache filling, against `npx vite preview --port 5194` after `npm run build`.
- `node tools/tris.mjs`, `tools/cartris.mjs`, `tools/casters.mjs`, `tools/raceprof.mjs` — triangles/draw calls by group, per car LOD, shadow casters, a race-frame CPU profile.
- `node tools/perfnow.mjs [track] [cam]` — fps, render scale and draw calls in a live race at Retina 2×.
  On Apple GPUs the timer queries are off (their numbers are never trusted there, and reading one back was a
  blocking round trip every frame): add `&gputime` to the URL for the `__gpuMs` readout.
- `node tools/_cpuframes.mjs [track] [secs] [port]` — main-thread ms of each race frame and what ran in the slow ones.
- `node tools/cuts.mjs [secs] [track] [speed]` — how often the TV director cuts in a simulated race.
- `node tools/fanprobe.mjs <ids…>` — fans standing on a road or inside the barriers (should be 0).
- `node tools/flow.mjs` — garage → race → pause → restart → simulated race (with travel): page errors.
- `node tools/tour.mjs <track> [n]`, `tools/camsheet.mjs`, `tools/shot2x.mjs` — screenshots.
- `node tools/_wetshots.mjs <out> [track] [weather:time,…] [cams]` — each wet scene booted once and shot through the
  cameras (`FLASH=1` also shoots a lightning strike's peak); `node tools/_quickab.mjs <out> <weather> <time> <cam> '{"name":"js"}'`
  — runtime toggles shot back to back in one live race.
- `node tools/raceshots.mjs <out> [track] [cams]` — one live race shot through a list of cameras (dev server :5190;
  `PORT`, `WEATHER`, `TIME`); `node tools/abshots.mjs <out> <track> <cam> '{"name":"js"}'` — the same moment with renderer toggles.
- `node tools/gpuab.mjs 5217,5218` / `node tools/frametimes.mjs 5217,5218` — GPU ms and uncapped frame-time percentiles
  (p50/p95/p99, frames over 33 ms) in a race, A/B across two served builds.
- `node tools/_progtrace.mjs` / `node tools/_linktrace.mjs` — per-frame shader program count and which programs a long
  boot frame linked (a frame that compiles synchronously); `node tools/_profsub.mjs <fn>` — CPU time under one function
  during a boot; `node tools/_progmap.mjs` — programs per material family.
- Every headless tool finds Chrome through `tools/chrome.mjs` (macOS Metal, Windows D3D11, Linux GL; `CHROME=` overrides).
- `node tools/_lookmatrix.mjs <out> [track] [look|weather:time,…]` + `python3 tools/lookcompare.py --pairs <file>` — every time of day × weather (race cam + a vista down the valley) and the TikTok reference scenes, and their tone / colour statistics against the footage (black and white point, percentiles, saturation, hue of shadows / mids / highlights, sky-to-ground, haze).
- `PORT=… node tools/_wxsweep.mjs <out> [track] weather:time,… [chase,vista,up]` — many weather × time conditions from one boot (the live forecast swapped per condition, same seed so the clouds stay put): the chase camera, a frozen vista and a look up at the sky. For tuning the sky; confirm with real boots.
- `node tools/tvsheet.mjs <track>` (TV director frames), `tools/horizon.mjs <track> <bearings>`, `tools/lookat.mjs`,
  `tools/carshots.mjs [team]` (studio angles) — more screenshots.
- `node tools/console.mjs <track>` — shader / page errors while a circuit boots and races (run it for all 14 after shader edits).
- `node tools/bootprof.mjs`, `tools/bootcache.mjs` — boot profile; cold vs cached (IndexedDB liveries + fan atlas) boot.
- `node tools/liveryhash.mjs [port]` — hash of every painted livery (proves a Livery.ts refactor is pixel-identical).
- `node tools/careerflow.mjs` — career map → round → results → Next round (travel) → next round's race screen.
- `node tools/introshot.mjs [track]`, `tools/menushot.mjs`, `tools/garageshot.mjs`, `tools/personshot.mjs` — intro / hub / garage part / garage person screenshots.
- `node tools/faceshot.mjs [outDir] [idx,…]` (garage faces, the line-of-sight hiding off), `tools/helmetshot.mjs` (pit-crew helmets in a stop), `tools/rb_scenes.mjs <garage|podium|grid|race|pit>` — people close-ups and their draw cost.
- `python3 tools/trees_fetch.py && node tools/bake_trees.mjs [--port 5191] [--preview id,…] [--encode]` — rebuild the trees (`public/trees/`) from the Poly Haven scans; `--preview` renders single scans, `--encode` only re-encodes the last bake's PNGs.
- `python3 tools/build_asphalt.py` / `python3 tools/build_grass.py` — rebuild the scanned road / grass textures (`tools/asphstats.mjs`, `tools/grassstats.mjs` print the procedural statistics they are matched to).
- `node tools/loadtime.mjs [track] [to,…]`, `tools/cpuprof.mjs <from> <to>` — boot and circuit-switch timings, CPU profile of a switch.
- `npm run build && node tools/pagesserve.mjs 5217 &` then `node tools/loadbench.mjs --ports 5217[,5218] --runs 2 --warm 3` — the
  load benchmark on a production build served like GitHub Pages (gzip, `max-age=600`, ETag): a cold visit (empty
  caches), warm visits, a circuit switch and a race start; first paint, garage, complete circuit (`__ready` without
  the settle), long tasks, bytes, and renderer / GPU-process CPU time (steadier than wall time on a busy machine).
  Several ports interleave A/B builds (e.g. an older `dist` copied elsewhere on a second port). `--net <Mbit/s>` throttles.
- `node tools/texhash.mjs [port] [track] [--warm]` — hashes of every 8-bit DataTexture in the finished circuit (diff
  two builds to prove texture-generation changes are pixel-identical; `--warm` hashes the cached copies).

## Steam (desktop build)

`desktop/` wraps the build in Electron with the Steam overlay and achievements (`steamworks.js`,
`src/core/steam.ts`); `cd desktop && npm install && npm start` runs it, `npm run dist:mac|win` packages
it into `release/`. `steam/STEAM.md` is the full checklist (Steamworks account, App ID, depots,
achievements, SteamPipe upload via `steam/upload.sh`, store page); store capsules are generated into
`steam/art/` by `tools/steamart.mjs` + `tools/steam_capsules.py`.

## Credits

All nine circuit centrelines are derived from the [TUMFTM racetrack-database](https://github.com/TUMFTM/racetrack-database)
(Technical University of Munich, LGPL-3.0), traced from satellite imagery.

People: avatars and animations from the [Microsoft Rocketbox Avatar Library](https://github.com/microsoft/Microsoft-Rocketbox)
(MIT, see `public/models/rocketbox/LICENSE.txt`), fetched by `tools/rocketbox_fetch.py` and converted by
`tools/build_rocketbox.mjs` (headless Chrome, `src/dev/rbconvert.ts`); team kits, head swaps, crowds and
poses are done in code. Teams, drivers and sponsors in the game are fictional.

Ground: the track asphalt is Poly Haven's [Asphalt Track](https://polyhaven.com/a/asphalt_track) scan and the
grass ambientCG's [Grass 001](https://ambientcg.com/view?id=Grass001), both CC0, packed by `tools/build_asphalt.py`
and `tools/build_grass.py` into `public/textures/`.

Trees: Poly Haven's CC0 scanned / modelled trees — [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree),
[Island Tree 01](https://polyhaven.com/a/island_tree_01) and [02](https://polyhaven.com/a/island_tree_02),
[Tree Small 02](https://polyhaven.com/a/tree_small_02), [Fir Tree 01](https://polyhaven.com/a/fir_tree_01),
[Fir Sapling Medium](https://polyhaven.com/a/fir_sapling_medium) and [Searsia lucida](https://polyhaven.com/a/searsia_lucida).
`python3 tools/trees_fetch.py` downloads them (millions of triangles: offline only) and `node tools/bake_trees.mjs`
(headless Chrome, `src/dev/treebake.ts`) bakes what the game draws into `public/trees/` (≈ 6 MB): 8-view impostor
frames of each full-resolution tree, sprays of its real leaves (every leaf and twig of one k-means cell, seen
face-on) for the near trees' leaf cards, and three near LODs (the scan's trunk and limbs decimated with
meshoptimizer + one oriented leaf card per k-means cell of its leaves, with shared wind weights).

## Last Frame

`lastframe.html`, code in `src/lastframe/`. An original first-person shooter seen through a chest camera: a fisheye lens, slow auto exposure, grain and compression, no crosshair, the gun moving on its own in front of you. Kessler Block is one map, a wet city block at dusk: a tenement, a warehouse, an alley with a bridge across it, yards and a street. Five modes (Team Fight, Last Team Standing, Hold Ground, Free For All, Gun Game), four weapons, frags and flashbangs, doors, breakable glass, lamps that can be shot out, bullets through thin walls, bots to fill any side, rooms by 4-letter code or invite link.

How the look is made:
- The map is data (`tools/lastframe/layout.py`): boxes with a material per face, props, lights, doors, spawns, loose props (`m.loose`).
- `tools/lastframe/bake.py` builds it in Blender and bakes its light with Cycles into one 4K lightmap, `denoise.py` cleans that with Open Image Denoise, `pack.py` writes `public/lastframe/`, and `volume.mjs` captures a grid of ambient cubes from the baked world so props, people, smoke and fog are lit by the room they're in. Loose props are left out of the bake, so they leave no shadow behind when they move.
- Every surface and prop is a Poly Haven scan (CC0; `fetch.py` downloads the sources into the git-ignored `assets-src/lf`, the surfaces that fill the screen at 2K). The pistol and the bolt rifle are scans too; the carbine and the pump gun are built and wear-baked in `guns.py`. `gear.py` models what people wear to the avatar's measurements, with ambient occlusion in the vertex colours. `dress.ts` draws what the bake doesn't need: overhead wires, shop signs, neon, posters, paint.
- `src/lastframe/lighting.ts` splices that light into three's physical material: the lightmap leans on the normal map by asking the cubes where the light comes from, the nearest lamps add their glint (the bake has no specular), walls get grime and rain streaks, puddles get ripples.
- `post.ts` is the camera. The scene is drawn once with a sub-pixel jitter; depth gives occlusion and the soft dark under each body at half size, and a march through the light volume at quarter size (fog that glows round a lamp, a beam from the flashlight); smoke, dust and rain go to a half-size layer tested against depth by hand. One resolve puts it all on the picture and blends it with the last frames (the anti-aliasing). Then shutter blur, bloom, auto exposure and the lens: fisheye, fringing, grade, grain, compression, water on the glass. It also mirrors the wet street. A machine that can't keep up loses resolution first (`govern`), then the air, the occlusion and the mirror (`Post.lite`).

The map's buildings are a kit, not boxes: Poly Haven facade modules placed by `m.unit` in `layout.py`, instanced in the browser by module and by block. Each module in the playable streets gets its own 128 px tile of a second 4K lightmap (`lm2.webp`), unwrapped flat from the front; the far blocks get none and take their light from the volume. Their windows use `roomGlass()`, an interior-mapped shader that puts a room behind each pane, some lit, some with blinds. South of the street there's a diner and a barber you can walk into, joined by a service passage, a tunnel under the block from the boiler room to the shed, and the tenement roof, reached by the fire escape.

**Ashgrove Ward** is the default location: a closed hospital on a stormy night (`tools/lastframe/ward_layout.py`, files in `public/lastframe/ward/`, loaded as `?map=ward` or no parameter), rebuilt from nothing in November as a ring round an atrium, 52 x 34 m, so there is never one way to anywhere. On the ground a south and a north corridor run the length of the building, joined at each end through the rooms and in the middle through the atrium: two storeys under a steel lantern, a colonnade down each side under the galleries, a planter round a dead tree, a kiosk, and a floor that came down from the north gallery and lies there as a ramp of broken slab you can walk up. South of the south corridor are ward A, reception (open on columns, the glazed entrance behind it, an ambulance backed up to the doors with its lamps still on and coming in through the glass) and triage; north of the north one the kitchen, the canteen, a chapel that goes up through both floors (lancet windows, a drum fire burning in the yard outside them, candles on the altar), the morgue and the plant room. The west block is exam, the nurses' station (a hatch onto the corridor), the staff room and x-ray (its viewing box still lit); the east block the pharmacy (a grille onto the aisle), the lab, the theatre and the scrub room. Upstairs a gallery goes all round the void, with the long ward to the west (one room, fifteen metres of beds and curtains), the children's ward and two isolation rooms to the east, side wards, an office and the records over the street, a day room, a dormitory and another ward over the kitchens, and openings from the north gallery that look down into the chapel. Under it a service tunnel runs from stair to stair below the south corridor, with the boiler, a cold store and a flooded store off it and a branch north under the east aisle to the furnace room, which has its own stair up into the morgue. Up and down: a stair at each end of the south corridor (each goes both up and down, `stairwell()`), the furnace stair, the fallen floor in the atrium, and a hole in the isolation ward's floor over the theatre (down only). Walls are placed by hand rather than gutted by `open_up`: most doorways have lost their doors (`way()`), nineteen still have them, and a dozen walls have a hole knocked through (`breach()`: ragged brick at the edges, the rubble on the floor either side). Somebody has been in since it closed and there's a generator running: a few tubes (some steady, some flickering), halogen site lights on tripods (`site_light()`: a hard beam across the atrium floor that throws a bar of shadow from every column, another along the north gallery), the theatre lamp, red battery lamps over the stairs and along the tunnel, green exit signs, bulbs on flexes, the furnace mouth, a television showing nothing. New kit pieces in `ward_kit.py`: `worklight`, `gurney`, `rubble`, `oplamp`, `lockers`. The atrium and the galleries are several rooms each (`acor_*`, `gcor_*`, and the well itself) so the clutter pass never hangs or lays anything where there's no ceiling or floor, and a last pass in the layout takes anything off a floor that isn't there (the stair wells, the holes). It plays as a stealth map: a bot only sees someone in the dark at a few metres (further if they're running, less crouched) unless a light is on them, theirs, the bot's own, or a lamp they stand under (`Match.litAt`), so turning the weapon light off (T) hides you and blinds you. Bake it with `--map ward --size 4096 --samples 128 --props`, denoise both lightmaps, `pack.py DIR --ward --tex`, `volume.mjs PORT ward` (about three minutes for the volume alone); `tools/lastframe/wardtour.mjs PORT OUT [stops]` takes the round of its rooms and prints how many nav points each floor has.

The store is played by day (`WEATHER.day` in `store_layout.py`, `SKY` a broken-cloud daylight HDRI): the hall is lit by the glass front and fifteen rooflights (`dayglass`, an emissive the bake keeps on its underside; anything that gives light now keeps its own faces in a room, `put()` in `bake.py`), the tubes barely count, bots see as they would in any lit room (`Bot.night` is off) and nobody starts with the weapon light on. The look follows a frame-by-frame study of body-camera footage and of the genre: interiors lit only by windows that the sensor cannot hold, a grade with most of the colour gone (`satK` 0.7), and a lens whose image circle crosses the corners of the frame with a warm rim (`FINAL` in `post.ts`). Its rooflights are real openings (the roof is laid in strips round `LIGHTS`), and a sun that exists only in the bake (`SKY.sun_bake`) lies through them and the front glass as bars on the floor and walls; by day the meter holds the bright part of the frame back further (`Post.exposureHi`). Inside the hospital the doors are gone: every interior doorway is a wide opening (`idoor`), ways and breaches are larger, so rooms look into each other. Interior walls peel and crack and floors carry dust and grit (`FRAG_GRIME` in `lighting.ts`). The kit carries baked contact shading in its vertex colours (`vertex_ao` in `bake.py`), and a kit-only change needs no light bake: `bake.py --nobake --props`, then the two `gltf-transform` steps from `pack.py` on its `props.glb`.

No door indoors is shut: the store's four hinged doors are open doorways like the hospital's (`idoor` in `store_layout.py`), and the hospital kitchen's walk-in is a room with its door standing open. Only doors onto the outside stay shut and boarded (`indoor.seal`). The store's sun is in the bake, and what the bake cannot hold takes it live: `weather.shade` in the map is the way to the sun and its strength (the bake's own lamp, 42), and at load the building is drawn once into a depth map from the sun (`Sun` in `sun.ts`, the outdoor system reused through `Game.sunIn`), with people, guns, doors and loose props drawn into a second, small one every frame. Whatever has no lightmap (people, a gun, litter, shelves) is lit by the sun where those maps say it reaches (`LF_SUN` with `LF_SUNIN`: sixteen fixed taps, no noise), and a lightmapped spot the sun reaches has exactly the sun's share taken off it where a body is in the way (`lfSunBar` in `lighting.ts`), so a body-shaped shadow lies in the sun bars, your own included.

Characters: the avatars' meshes are rounded at load (`refine.ts`: each triangle cut in four and pushed out onto the curve its normals describe; once for everyone on Medium and up, twice for your own arms and hands), your sleeves are solid and run off the edge of the frame, the thumbs close on the grip, and seen from the chest camera your shoulders stay fixed to the lens (`Soldier.view`), so looking at the floor shows arms and floor and nothing hollow. The torso leans the way it is looking (it leaned backwards when aiming down). The face blur is centred on the face (`Soldier.faceAt`), not the jaw joint. The navigation graph drops anything that cannot lead back to a spawn (`nav.ts`), which was six points on a desk upstairs in the hospital where a bot would stand for the rest of a round. The automatic graphics level undoes any step down that did not buy at least 8% frame rate and any step up that lost it (`Game.govern`).

The store's stock is printed: `tools/lastframe/packtex.py` draws one sheet of packaging (`tex/lf_pack_c.webp`, 8 x 8 cells: cartons, bags, tin and bottle labels, shelf tickets, cardboard case sides and a taped lid, offer cards; every brand made up, all of it faded), and the kit maps it by UV (`pbox`, `cbox`, `lrod`, `cellr` in `ward_kit.py`, material `lfpack`), so a facing is a box with a name on it and a case has its maker's print and a despatch label. The scans the kit's steel, timber and board are projected with (`TRIPLANAR` in `world.ts`) are now loaded on the store as well; they were not in its texture list, so its fittings had been drawn in flat colour. Kit changes need no new bake: `bake.py --map store --props --nobake --out <last bake's folder>` then `pack.py <folder> --store --tex`.

The front page (`Hud.home` in `ui.ts`, the `.home` rules at the end of `ui.css`) is the live feed of the chosen location edge to edge with the console laid over its dark side: the title, one Play button (Enter), host and join beside each other, the two locations as tiles that switch the feed, and a service record added up from the case log. `tools/lastframe/thumb.mjs` redraws the tiles' stills.

The frame is mostly the processor handing draw calls over, not pixels, so that is what was cut. A kit module that stands in fewer than five places in a block is no longer an instanced mesh per material: `weld()` in `world.ts` bakes those into one mesh per material per 20 m block, with each one's tint in its vertex colours. Small and flat things (`userData.small`) cast no shadow and are not drawn from the far end of the building, and a weapon light that is off draws no shadow map (`shadow.needsUpdate` set by hand in `Game.lights`). Graphics is a pause-menu setting, Auto, Low, Medium, High or Ultra (`TIERS` in `game.ts`): each sets how many of the screen's own pixels are used, how many pixels the scene is drawn with (`mp`, up to `ss` times the screen's on High and Ultra, which is what keeps the magnified middle of the fisheye sharp), shadow map size and how often it is redrawn, floor reflections, shutter blur, how far small things are drawn, and texture filtering. The picture is laid onto the screen in `FINAL` with a five-tap Catmull-Rom filter (`srcAt`), so a lower level is still sharp. Auto starts from the graphics card's name (`guessTier`), steps down when the frame rate stays under 45, tries a step up after a quarter of a minute at full rate and gives up after two failed tries (`Game.govern`); resolution is the last thing it gives away, after the level, the air and the occlusion. The picture is clean: no grain, no lens specks, no macroblocks, no soft edges or soft hands, half the colour fringe, and only a dither under one step of the screen's depth; the body seen from inside fades by blending, not by a stipple.

A second pass on a fanless M1 at Retina 2x (2026-11-12), where Low was running at about 30 frames a second and the governor had shrunk the picture to hold even that, which is what read as grain. What it found, with `renderer.info` per pass and a free-running frame count (a `readPixels` after each frame adds a fixed 6 ms and hides nothing but itself):
- People were drawn in every pass whichever way it looked (skinned meshes had no bounds). Each `Soldier` now carries a ball round where it stands (`bound()`), so a lamp's map and the sun's draw only who is in them; a body with a wall between it and the lens is not drawn or posed at all (`Game.inSight`, five lines against `World.open`, which counts only walls, floors and roofs); across a room it wears the mesh as it came (`setFar`).
- What never moves throws its shadows from a few merged blocks of bare positions (`casters.ts`), not a mesh at a time, and the walls lay their depth down first from two such meshes (`Post.depthFirst` 1; 2, everything, is only worth it on Ultra). Your own arms and gun are drawn first and the walls last, so nothing behind either is shaded.
- Resting crates and bags stand in the sun's big map until something moves them (`Game.sunRest`), where they used to be redrawn into the movers' map every frame.
- Lights are on every layer: a pass that saw fewer lights than the last made three look every material's program up again each frame (`getProgram` was 2.6 ms). The building's matrices are frozen (`matrixAutoUpdate`).
- The muzzle flash, the flashlight's bounce and the arm fill are three numbers in the surface shader (`LF.softP`), not three of the renderer's point lights, and only the nearest of other people's flashlights lights the room. The flashlight's own shadow map stops at 20 m.
Draws per frame on the shop floor went from about 1470 to 600 on Low and triangles from 3.2 to 1.5 million; Low holds the screen's rate at its full size, with shutter blur. The picture is steadier too: each frame is a smaller share of the anti-aliasing (`RESOLVE` 0.09, 0.14 on your own arms), the occlusion's sample pattern no longer turns every frame, and an upscaled picture is sharpened less (0.22), not more.

The sound never stops. A bed of looped pink noise (`Sound.pink`, fourteen seconds with its end run into its beginning) in three bands, the rain if the map has any, and a mains hum go straight to the output round the compressor and the ducking, so a shot or a flashbang cannot turn the room down. Nothing is scheduled per frame any more (the listener is set directly, zone levels only change when the zone does, with slow ramps), the compressor lets go quickly, and the context is resumed whenever it is found stopped while the page is in front (`Sound.wake`). It starts on the first click anywhere, the menu included. `aud.mjs`-style check: an analyser on the master reads the level every 0.3 s while the player is moved between rooms.

Every lamp can be shot out (`Game.lampShots`, `lampOut`): each screen tests the same shot's path against every lamp (a sphere, or for a tube anywhere along its length), so it goes dark for everyone. The lamp's glow goes, its share of the baked light is taken back out of the surfaces, the people and the fog round it (`lfFlickDim`, now eight places in the shaders, given to the nearest lamps that are down; a spot's patch is pushed out along its aim, `reach` and `aim` in the layout's light), its shaft through any window or doorway goes, and the host's bots stop seeing whoever stands under it (`Match.lampOut`). They come back on at the next match. `tools/lastframe/lamps.mjs PORT OUT` shoots one and checks.

The camera meters the way a body camera does (`EXPO` in `post.ts`): besides the average it measures how much of the frame is bright (the root mean square of a 16 x 9 grid, each sample capped so a bare bulb doesn't count) and never opens further than keeps that from burning out, and it shuts down on light four times faster than it opens to the dark. So the pool of your own weapon light shows the wall it's on and the room round it falls away to black, and switching the light off lets the sensor open up to what the lamps give. The lens is only sharp in the middle and goes soft toward the edges, and anything nearer than half a metre (the wearer's own arms) is out of focus (`tDepthF` in the final pass). The fill that keeps the arms readable stands behind the lens now: among the arms it burnt whatever passed closest to it white.

Hard floors give back what stands on them (`SSR` in `post.ts`): for every pixel whose normal points up, a ray is marched through the depth at half size and coloured from last frame's picture, weighted by Fresnel so it shows at a low angle the way lino does, each ray a little off true and four taps wide in the resolve so it's a smear, not a mirror. A lamp, a lit doorway or someone's weapon light lies along the corridor floor toward the lens. `Post.reflections = 0` turns it off; it goes with the rest in `Post.lite`. A glint one pixel wide is held to a few times its neighbours before it reaches the bloom.

The bots' path points stand a metre apart on whole numbers, so a doorway has to hold one with a body's width to spare or the room behind it is cut off for them: `grid()` in `ward_layout.py` slides any door, way or breach that doesn't onto the nearest whole metre (two upstairs rooms were islands before it). Some bots that find themselves standing in a lamp's pool with nobody in sight stop and shoot it out (`Bot.lamp`), and one caught on a corner sidesteps before trying again (`nudgeT`). `tools/lastframe/botwatch.mjs PORT [map] [seconds]` runs a bots-only match and reports who stood still, the time spent on each floor and the lamps they put out; `thumb.mjs` takes a location's card picture.

**Gun Game** (`mode: 'gun'`, `GUN_LADDER` in `shared.ts`): everyone against everyone, a new gun every two kills (carbine, pump gun, bolt rifle, pistol), the gun changing in your hands as the second one falls (`Ev` `arm`, `LocalPlayer.rearm`); a boot (Z) sets whoever it kills back a gun; the first through all four wins. Bots look where their path leads, two points on, instead of at their feet, and some of them put a few rounds through the corner you just went behind (`Bot.supp`), which thin walls don't stop.

Picture (November 2026): much less sensor grain on the night maps (`grainK` 0.45, the colour blotches nearly gone), the exposure opens further (`exposureMax` 5, hospital key 0.16, store 0.2), the ambient floor is higher, and people get their own floor of light and a rim (`LF_PERSON` in `lighting.ts`, `person` in `applyLF`) so an enemy is never a black shape on black. The first-person sleeve now ends in a fixed hem instead of a per-pixel dither (no speckle), and the gloves are drawn as tactical gloves in the body shader: knit back, suede palm with a stitched seam, ribbed cuff and strap, moulded knuckle pads, creased finger joints. Every player also wears a steady green recording light on the chest camera and a second on the back of the rig (a small unlit sphere plus an additive halo sprite on `Bip01_Spine2`, `LED_*` in `soldier.ts`; hidden on your own body in first person).

It reads as a working shop that people left in a hurry: the shelves are mostly full (boxes, tins, bottles, bags, overstock on top; `_stock` in `ward_kit.py`), the produce still has its colour, most of the hall's tubes and freezer banks are on, and there are columns under the trusses, two duct runs, promotion banners, pallets on offer in the aisles, tag gates and baskets at the door. The ring, the back rooms and the loft stay dark. The fittings take real scans through the `TRIPLANAR` table in `world.ts` (painted steel, cardboard, labels). It has printed signs (`storeSigns` and `storeAtlas` in `graffiti.ts`, placed by `m.signs` in the layout and packed as `signs`): a board over each department, numbered aisle markers with what is down each one, staff-only plates. Scanned props sit on top of the kit: a cash register on the lanes, bins, and loose tins, bottles, boxes and crates that can be kicked. A round into stocked shelving bursts something and may send a tin to the floor (`Game` shot handler). Store-only sounds: a trolley rolling on its own, a tin coming off a shelf (`Sound.trolley`, `Sound.tin`).`?map=store`, `tools/lastframe/store_layout.py`, files in `public/lastframe/store/`) is the second location: a big-box grocery store that shut one night and never opened again, 60 x 44 m. One hall 6.4 m to the deck with the roof trusses under it: the glass front and eight till lanes, produce gone to black on the west side, eight runs of shelving north to south with a cross aisle (two runs toppled, a few bays missing as cut-throughs), freezer banks and chest freezers to the east, the deli, butcher and bakery counters along the back wall. The middle of the back half has been cleared and the trolleys stood nose-in in a ring round something under a sheet, with candles. Through the strip curtains: a back corridor, the prep kitchen, the meat cold room with its rails still loaded with wrapped shapes, the freezer, and a stockroom with racking to the roof and the dock doors down. Upstairs is a loop: the manager's office over the pharmacy (its windows look down on the tills), a grating catwalk along the west wall over the produce with its own stair by the deli, a loft over the cold rooms where somebody has been sleeping, and a gantry stair down into the stockroom. It reads as a working shop that people left in a hurry: the shelves are mostly full (boxes, tins, bottles, bags, overstock on top; `_stock` in `ward_kit.py`), the produce still has its colour, most of the hall's tubes and freezer banks are on, and there are columns under the trusses, two duct runs, promotion banners, pallets on offer in the aisles, tag gates and baskets at the door. The ring, the back rooms and the loft stay dark. The fittings take real scans through the `TRIPLANAR` table in `world.ts` (painted steel, cardboard, labels). Store-only sounds: a trolley rolling on its own, a tin coming off a shelf (`Sound.trolley`, `Sound.tin`). Its kit pieces (`gondola`, `gondolax`, `endcap`, `checkout`, `cart`, `freezer`, `coffin`, `producebin`, `rack`, `strips`, `hooks`, `aislesign`, `trussbay`, `cardstack`) are in `ward_kit.py`; `tools/lastframe/storetour.mjs PORT OUT` walks it. The sprinkler main that bursts runs under the back corridor's ceiling here. The other earlier locations (Kessler Block, Harrowgate House, the Pinewood Motor Inn, the Trenches, the cove) were removed in November 2026: their data, layouts and cards are gone (in git history), and the notes about them below describe code paths that are now dormant.

Lightning (`Game.night`): the strikes that light the sky now reach indoors too: a cold lift over every surface for a blink (`LF.flash` in `lighting.ts`), and the window shafts that come from the sky blaze with it (`Shafts.bolt`), so a strike throws the window bars across the floor.

The weapon is held the way a chest camera sees it: at the hip it sits level with the lens in the lower right, canted, the support arm reaching out under it, so it's seen from the side rather than down the back of the optic; aiming raises it to the eye with little zoom (a body camera can't zoom). The lens is 100 degrees. The body is heavier: slower to get going, to stop and to turn back, and every stride shows in the picture. Interiors decay in the shader: brown runs where water came down the walls, mould up from the floor, dust on floors.

Someone's weapon light pointed at the lens floods it (a glare sprite per other light, sized by how straight it's aimed, hidden when a wall is between); every shot lights the room; a faint fill under the lens keeps the arms and gloves readable; the chest mic hears every breath and every step. The picture stays sharp: the resolution governor gives at most 20% before it drops the air, the occlusion and the reflections, and fog is thinner on every map.

The camera behaves more like a body camera's: in the dark the sensor gains up, so the grain comes up with it and then blotches of colour a few pixels across (`gain` in the final pass, from the exposure), and the microphone saturates: everything goes through a soft clipper after the compressor, so a shot close by crunches.

Walls lose their plaster in places (`plaster` in `ward_kit.py`: a ragged lip round a patch of brick and mortar), about half the windows have venetian blinds with slats bent, missing or come down at one end (`blinds`), and every door has hinges, a kick plate and either raised panels (wood) or a wired window (steel), built onto the leaf in `world.ts`. The health bar, like the ammo count, only shows when you've just been hit or while it matters: a body camera has neither.

Rooms on every map get skirting boards and a cornice from `clutter.trim()`: real boards stood off each wall's face, broken at doorways, baked with the rest.

All the maps get a last pass from `tools/lastframe/clutter.py` after their own layout: what people leave behind. It goes round every room putting things against the walls (boxes, bins, bags, chairs, bottles, radiators; a share of it loose, so it can be kicked and shot about), things on the walls (notice boards, conduit and switches, clocks, pictures), litter, plaster and broken glass on the floor, cables and tiles hanging from the ceiling, and along the yards' walls and fences crates, pallets, tyres and cans. It keeps off doorways, spawns, stairs and whatever was already there. The pieces that aren't Poly Haven scans are modelled in `ward_kit.py`.

The camera sits on the vest, 13 cm under the eyes, and the wearer's own body is drawn lower with it, so the shoulders don't crowd the lens.

Bots spread through the map: about a third of the time a bot hunts a foe (usually the nearest, often the people playing), sometimes it goes where the shooting was (`Match.hot`), and otherwise it works a part of the map that no one on its side is in or heading for (`Match.claimed`). Teams are 8 a side by default (you and 7 bots against 8), up to the 16 a match holds. One that sees someone calls it out, and its side within 50 m comes (`Match.callout`). Each side starts inside a building on the three building maps (hospital: the staff end against the laundry and cells; motel: the office and front rooms against the diner and kitchen; block: the shop, lobby and kitchen against the offices), and a spawn is snapped onto the nearest nav point so nobody starts inside furniture. After the first spawn nobody goes back to their team's corner: a respawn is scored over forty points on the nav graph and the team's spawns, out of sight of the other side and not too close, but within a short run of it (18 to 42 m), near friends, and for a bot measured from the humans it's against. With a player standing still, the nearest enemy went from about 60 m to about 26 m in the hospital and 55 to 30 on the block.

Every weapon light also lights the room back: a soft fill, without a shadow, stood off the wall where the beam lands, sized to what a wall gives back of the beam.

The front page and the setup screen come up at once: the location loads behind them (a still of it from `public/lastframe/thumbs/`, made with a probe screenshot per map, and a load line under it), and a start pressed before it's ready fills as it loads and goes when it can (`Game.whenReady`, `Hud.whenLoaded`). Textures come in as ImageBitmaps off the main thread, `world.bin`, `props.glb` and the light volume download together, and the shaders compile with `compileAsync`. The made-up guns (carbine, shotgun, scope) get a fine tiling grain as a normal map and a matte, less metallic finish at load (`grain()` in `soldier.ts`); `guns.py` writes WebP textures. The camera stamp reads like a body camera's: date, T and local time with the UTC offset, model and serial.

The locations are picked on the setup screen, as cards with their picture. Kessler Block is the wet city block at night, played indoors: the alley between the tenement and the warehouse is roofed and walled into a loading hall with the bridge across it, so there are three ways between the buildings (the hall, the bridge, the tunnel under it), and the street and yards are only seen through the windows. Porthenys Cove is out of the rotation while every location is indoors (`OUTDOOR` in `world.ts`; `?map=cove` opens the hospital). It is an invented Cornish fishing village on a June afternoon: real ground (`coveland.py` is the height function, `cove_layout.py` the village, lanes and planting, `cove_house.py` cottages built as walls with real openings, `cove_kit.py` their joinery and the clinker boats; `collide.ts` walks, shoots and checks slope against the heights, and Rapier gets a heightfield), and its own files under `public/lastframe/cove/`. Each location is a page load (`?map=cove`), and a guest joining a room moves to the host's location. Bake it with `--map cove --size 3072 --samples 48 --props` (about 4 minutes), denoise `lightmap`, `lightmap2` and `lightmap3`, then `pack.py DIR --cove --tex` and `volume.mjs PORT cove`. A change to planting or spawns alone only needs `--nobake`, then `pack.py`.

Daylight works differently from the block. `bake.py` turns the HDRI so its sun sits where the map wants it, clips the sun out of the picture and replaces it with a lamp, and bakes only the sky and the bounce (two passes: all indirect with the lamp on, direct with it off). The sun itself is drawn live (`sun.ts`, `SUN_GLSL` in `lighting.ts`): everything static goes into one 4096 depth map at load, people and doors into a small map round the camera each frame, and cloud shadows drift across both. So normal maps answer to the sun, and a person walks in and out of a house's shadow. `water.ts` is the sea: a polar grid reaching the horizon, a sum of swells, a scrolling wave tile, the real sky in the reflection, sun glitter, and foam driven by the seabed's depth and `near.webp` (what stands in the water). `grass.ts` grows blades round the camera at three densities, reading height, splat and light in the vertex shader; a blade costs almost nothing past its triangles. Scrub is culled by distance (`vegCells`). `tools/lastframe/coveperf.mjs` breaks the frame down; the cove takes about 20 ms headless at 1600x900 with six bots.

How it plays: free aim (the gun moves inside the frame first, then the head turns; raising the sights slides the frame onto it, and it can be turned off), hits to the legs limp you, hits to the arms shake your aim, wounds bleed until bandaged (H, two of them, 3.2 s), near misses shake you and spread your shots, Z kicks doors in and people over, F picks guns up off the ground, reloads keep one in the chamber and take longer from empty. Rounds are lethal: three to the chest with the carbine.

Light through the windows (`shafts.ts`): each pane finds the strongest lamp it can see on its other side (a ray from the glass to the lamp, so one behind a wall doesn't count), or the sun on the cove, or failing both the night sky, and throws a shaft of it into the room behind: the window pushed along the light's way down to the floor, drawn into the air layer by marching the view ray through that slanted box and stopping at whatever is in front. It is soft at the sides, strongest at the glass, comes through in slats where blinds hang, follows its lamp when it flickers, and fades out within a few metres of the camera so standing in one doesn't fog the lens. Brightness saturates, so a sodium lamp right outside is a bright slab and not a white-out. Doors do the same where a lit room meets a dark one (the light on one side at least two and a half times what reaches the other): the shaft is there only as the door opens, and grows with it.

Everything is played indoors (`tools/lastframe/indoor.py`, run by each layout before its clutter): a door with the outside on one side is shut and nailed with boards, a window that gives onto the outside gets a barrier a round passes and a person doesn't, and down the middle of every corridor a lane is kept clear (`clear_halls`: anything solid standing in it is taken out, things against the walls stay). Doors are never narrower than 1.1 m, and people don't block each other: you walk through a teammate in a doorway.

The buildings are opened up (`open_up` in `indoor.py`, after `seal`): `Map.wall` records every wall it builds, and each wall with indoors on both sides is either gutted (about 60%: the wall comes out, leaving the beam it held, a stub at each end, columns every 4 m or so, debris along the line, and a rail if it stood at the edge of a drop) or widened (its doors come off and their openings go to 2.4 m, and a long wall gets a 3.2 m way through broken in). Stair, bath and cell walls are only widened. A long wall that's indoors on both sides for part of its run gets its openings in that part. Then `clear_ways` takes anything solid out of 1.6 m either side of every doorway and opening and 1.2 m round every stair tread, and the clutter pass keeps off the openings too (`Map.openings`). Rooms are furnished for what they were (`furnish` in `clutter.py`, before the wall clutter): groups picked by the room's name and the map's style (a table and its chairs, some pushed back or knocked over; a sofa round a coffee table with a TV; a bed and its nightstand; a ward bed with its drip and screen; shelves back to back; pews in rows; crates), sized from each model's glTF bounds (`dims`), turned to the room's axes, and stood clear of every doorway, opening, spawn, stair and each other. About 75% of the indoor walls are gutted, doorways go to 3 m and breaks to 4 m, and no opening comes out onto a flight of stairs (`open_up` slides it along the wall or drops it). Stairs are walked: the step-up probes the floor a hair wider than the body and checks headroom from knee height, so the next riser under the body's front edge doesn't stop you. The reserve is unlimited (every reload is a full magazine; the HUD shows the magazine over infinity). Weapon lights are cold-white LEDs with a hot spot, the reflector's ring and a wide spill (`beamCookie`); other people's lights use the same pattern, the nearest casts shadows, each draws a narrow beam in the dust as far as the first wall (`beamGeo`/`beamMat`), and their lens glints from anywhere in front of it, with an LED starburst when it points down the camera (`glareTex`, eased visibility). The camera sits on the chest at 1.4 m and sways and rolls with the stride and the breath; the image is sharpened harder and the housing window has grease on it that smears round bright lights.

Each side starts somewhere new every round (`Match.pickAnchors`): a roomy spot picked at random on the walkable graph, the other side's a long way from it, and everyone on a side spread round their own; Free For All drops everyone at random. The graffiti is drawn in real hand styles (Sedgwick Ave and Sedgwick Ave Display, Permanent Marker, Bungee, through `@fontsource`): throw-ups blown up from the letters with round strokes and painted letter by letter over a black keyline, tags with their swoops, crowns and crew letters, pieces with a fade, a band, a 3D drop, a cloud behind and shines, blockbusters, warnings, a stencil; `markUp` puts pieces on the long walls and gathers tags round everything. The clutter pass is denser than it was, and the hospital and the motel get body bags on the floor (`bodybag` in `ward_kit.py`) and the odd ring of candles burnt down, still lit (`candles`).

Walls and floors (`graffiti.ts`): three sheets drawn into canvases at load and laid on surfaces as instanced quads lit like anything else (`Sheet`, through `applyLF`), so the flashlight brings them up and they go black in a corner. The graffiti follows what writers really do: tags (one colour, a fast handstyle, an underline swoop), throw-ups (a quick fill, an outline in a second colour, a black keyline round the lot, star highlights), blockbusters (big square letters with a 3D drop and a fade), stencils (hard edges, overspray, the bridges that hold the letters), and the scrawled warnings of whoever was here; with drips, a soft spray edge and years of wear, and tags gathering round a piece. Posters are pasted up in runs (a missing person, a condemned-building notice, a gig, a quarantine, a lost dog, a film, an evacuation plan, a typed page written over), yellowed, stained, folded, a corner torn off, tape where they're held. Papers lie all over the floors, drifted against the walls: typed letters, forms, charts, newspapers, notebook pages written in a hurry, photographs, case files, with dirt and boot prints. Each piece is placed from inside a room by a ray to a wall and more to its corners, so it only goes on a flat run of wall. About one room in six, picked by the map's seed, is where it went worst: pools and old blood over the floor, drag marks, sprays and hands up the walls. Blood only lands on what you can see (`real` in `collide.ts`), so nothing hangs in the air, and a body bleeds onto the floor for a few seconds (`Fx.bleed`) before the pool spreads.

Blood is its own layer (`bloodAtlas` in `fx.ts`): 16 cells at 512 px drawn as wet paint, one body per mark with a radial fall from near black where it's deep to red where it thins and a translucent rim where it ran out; droplets thrown with tails and satellites pointing the way they flew; runs that thicken to a bead; old blood gone brown-black, darker at the edge, cracked. It's lit and glossy, so a pool shines under the flashlight.

Blood (`fx.ts`): a round through someone throws a quick puff that is gone in a blink, drops that fly, fall to whatever floor is under them and leave marks there (or run down a wall they hit), and a spray on whatever is behind them, turned so its runs go down the wall. Bodies leave a pool on the floor under the head that spreads, the wounded leave a trail, and only blood right up close (1.3 m) reaches the camera's glass (`splatter` in the final pass). The marks are drawn into the second half of the decal atlas (`bloodCells`).

Blood, second pass (`fx.ts`, `soldier.ts`): the sheet is 5 x 5 cells with four more kinds (runs, mist, cast off, a boot print) and a relief normal map made from its own alpha, so the rim of a pool catches a torch. Every mark carries when it landed (`aLife`): the shader dries it from its thin edge inward, wet red to rust brown, glossy to dull, over about two minutes; what the map came with is dry from the start. A splash on a wall goes on running (`run()`: the run cell is let out from the top down), from further than 1.5 m only the mist arrives, a drop that lands at an angle lands long, a body bleeds in pulses and its pool creeps out a tongue. Anyone who steps in a pool younger than 150 s leaves nine fading boot prints (`tread()`, called on every footfall). Blood must lie on a surface (`rayAt`, which now counts thin walls but not doors or panes). Where a round went in shows on the body: `Soldier.wound(zone, dir)` puts up to four soaking patches in the avatar's rest space, drawn in the body shader and in each soldier's own gear material, your own sleeves included.

Redaction (`Game.redact`, `faces` in the final pass): every head the camera has a line to is followed the way redaction software follows one (the track eases onto it, so it runs a beat behind, and it is drawn generous) and covered with an oval of heavy blur, laid on the picture before the lens bends it. Up to eight at once, nearest first; the living, the dead and your own side alike.

Bots, second pass (`bots.ts`, `match.ts`): each has a `nerve`. The careful ones crouch and hold the corner you went round, the bold ones come after you by another way (`nav.path` with more wander). An empty magazine in a fight sends them off the line to change it; a round in the body throws their aim off (`hurt`), so landing the first one wins; someone sprinting across their sights is harder to hit. They carry one frag and one flash a life and put one through after you when you break their line (`botNade`, never onto their own side), and a flash blinds them as it does you (`flashed`). On a side with people playing, two in five of its bots stay with their person (`buddyFor`): a few steps off, watching the way you aren't, running to catch up. A side talks on its radio (`Match.say`, a `chat` event with a `team`, one voice every three seconds): contact and where, reloading, hit, frag out, man down, a word when you drop someone.

Hospital fittings (`ward_kit.py`, the fittings pass in `ward_layout.py`): fire points, gel dispensers, notice boards and telephones hung on every clear stretch of corridor wall (`wall_free`, from the same door list the bump rails use), rows of bolted seats, oxygen racks and resus trolleys along the longer ones, sinks, two bedside monitors still lit, a lift stopped with its doors a hand apart on both floors, a drinks machine still lit beside it, the sprinkler main under both corridors' ceilings, a plate and a switch beside each door, break-glass points with their bells, and the worn coloured lines on the floor that led to departments.

Dying (`Game.deadCam`): the camera stays clipped to the vest, so the picture is where the ragdoll's chest is and which way it faces (a basis from the spine, the head and the two shoulders, eased onto each frame), not an animation. Hitting the floor jolts it, and half the time knocks it off its clip (`dc.loose`): it bounces, skids, stops against walls and settles on its side pointing back at the body or down the longest clear stretch of floor. Every knock tears the feed and spreads the colour fringes, a heartbeat on the chest mic slows and stops, there is blood on the glass, and the signal goes at 4.3 s.

What still lives there (`Game.stirring`, `vermin.ts`): moths circle whatever lamp is still lit, water comes through the ceilings of the rooms the rain has got into a drop at a time, and five rats keep to the skirting on the bots' own path points, sitting, making short runs, and bolting from boots within four metres or from any shot.

Round seven: nothing strobes. Lightning is sound only, a shot-out lamp just goes dark, flames barely move, a torch in the lens is a soft bloom that eases in (never a star across the frame), bots keep their torches as they are for ten seconds at a time, muzzle light is under half what it was, and the exposure moves at less than half the speed. Matches run 20 minutes (Team Fight to 100, Free For All to 50, Hold Ground to 400, rounds four minutes each, first to 8) and a person waits 7.4 s for the next camera. The feed dies as a digital one does (`glitch` in the final pass: blocks that stop, slide and posterise, bands that shift) and ends on an evidence card (`Hud.down`, `.lost.on`): the frame freezes, greys and goes under black, then RECORDING ENDED, the file name, the duration and who did it rise in one after another. A camera knocked off its vest is a rigid body now: it leaves with a spin (`dc.w`), each bounce and wall knocks the spin somewhere new, the floor takes it out, and it rocks over onto its flat side. Heads are blurred half as wide again with twelve taps. Ten larger rats with eyeshine squeak when put up; moths are bright, more of them, and three always find your torch beam; drips fall in every room and are heard; and every couple of minutes a coupling on the sprinkler main lets go down the corridor (`Game.pipes`, `Fx.jet`, `Sound.spray`): a bang, fourteen seconds of water at full bore, then a dribble, and the bots come to look.

The sparks that weren't lamps (`shafts.ts`): the dust lit by a window used a grain that changed every frame, so wherever a shaft crossed the picture it was a column of twinkling points that the lens blew up into balls. The grain is fixed now, the slats soft, the veil capped well under the window's own brightness and the gains roughly halved on every map. Thin polished tube on the hospital kit is dulled (`world.ts`), a highlight has to be bright both across and along to pass the resolve, and water, moths and rats' eyes are lit by the scene instead of lighting themselves.

The wearer (`player.ts`): `stress` (rounds going past, low health, bleeding, a fight a moment ago; up in a quarter second, down over many) drives a fine 9 to 13 Hz tremor on the gun that really moves the barrel, a reload up to 40 % longer, and a fumble (the magazine catches the lip of the well and has to come back out, or a shell is dropped on the floor) with a chance of up to 70 %. The camera is clipped to the vest, not the head: `bodyQ` is the wearer and the gun hangs off that, the picture is `bodyQ` times the mount (`mountP/R/Y` where it has slipped to, `jigP/R` stiff springs that ring after every footfall, landing, shot and hit). Sprinting and knocks work it loose; every couple of minutes when nothing is happening, or sooner if it has slipped badly, the support hand comes off the gun and squares it (`fixT`, 1.3 s, `Soldier.camHand`, `cover` in the final pass), and stops at once if the hands are needed. Breathing is the chest under it (`chest`, `exert`). Sleeves and gloves get folds, weave and grain as a bump in the soldier's patch of the avatar shader, sleeve ends dither out instead of ending in a flap, and guns get edge wear, scuffs and dust (`worn()`).

Guns: reloads are poses on a timeline (`RELOAD_MAG` and the others in `player.ts`, Catmull-Rom between keys), with the gun jumping as the magazine seats and the bolt goes home; the bolt rifle's bolt stays open while it's loaded; a hot barrel smokes after a string of shots. The pump gun in `guns.py` is modelled with its ejection port, pins, ribbed barrel and bead, knurled magazine cap and recoil pad. Bodies seen from outside keep their feet planted and step round when they turn, and carry the gun low across the body when they run.

The front end is evidence software: each match is a numbered case, the menu keeps a case log, and the final report draws your kills and deaths on the match's timeline.

Physics (`physics.ts`, Rapier, about half a millisecond a frame): the map as fixed cuboids beside the game's own box world. Bodies are twelve rigid parts on joints, with hinge and cone limits and a muscle tone that fades in half a second, so a body crumples before it goes slack; the round's push lands on the part it hit, and they can be shot and blown about where they lie. Guns fall out of hands, magazines out of guns, glass breaks into shards with teeth left in the frame, 73 props can be shot, kicked and thrown. None of it decides a match: each browser simulates it from the same shots and blasts. What does decide a match stays in `collide.ts`: doors there are turned slabs on a spring (`Door`), rounds pay for the thickness they cross and skip off hard surfaces at shallow angles (`ballistics.ts`), grenades run a fixed step so every browser agrees (`nade.ts`). `player.ts` has the body: mass, a slide from a run, vaulting (Space with forward held at a ledge up to about 1.5 m), recoil on springs that settles back after a burst.

**Modelled, not boxed (November 2026).** Until this pass a location was boxes with scans on them (the hospital's whole shell was 25,000 triangles) and its fittings were rods and blocks. Now there are three layers, all built by Blender:

- *The joinery* (`tools/lastframe/arch.py`). After a layout is built, this pass reads it and models what a builder fixes to walls and holes: a moulded skirting (a coved tile in the tiled rooms, a rubber base in the shop, a stone course under the brick) along the foot of every wall that stands in a room, mitred round outside corners and dying into the door frames; a dado rail on the paint line of two-tone rooms; plaster cornice under the old ceilings and a shadow angle round the suspended ones; door linings through the wall with a stop, hinges, mitred architraves on both faces and a threshold strip; windows with chamfered frames, mullion, transom, glazing bars and a bullnosed board on the room side; hatches cased on four sides; pipe rails as round tube on base plates; a nosing on every tread; and tiles gone from the suspended ceilings (`plan_holes`, `cut_ceiling`, `voids`: a real hole into the void, the T-bar grid left across it, hangers, a pipe or a run of cable above; a hole is cut over every hanging tile the clutter pass left). It works from the finished geometry, not from the layout's own notes: it walks every side of every wall box at floor, rail and ceiling height (`wall_runs`) and keeps the stretches that stand free in a room with a floor under them, so any layout gets it and nothing has to be marked up. `structure()` runs first and adds real boxes: a pier each side and a beam across every four metres of corridor (the piers take the room's finish, the skirting goes round them), and in the shop's sheds the positions of steel columns against the walls. `steel()` then models those as rolled H-sections on bolted base plates with a yellow guard, channel girts between them and crossed wind bracing in the odd bay; `services()` hangs lagged pipe, steel pipe and a red main on trapeze hangers, and a cable tray down the other side, under the ceiling of any concrete room. `layout.py` records every casing and rail it makes (`m.casings`, `m.rails`) so the pass can take the stand-in boxes out and put the real thing in. Everything is quads with their own rectangle in a second lightmap (`lm2.webp`, `--size2`), lit by the bake like the walls, denoised rectangle by rectangle in `bake.py` (a whole-sheet denoiser smears one moulding into the next); the world file marks those meshes `lm2` and `world.ts` gives them the second sheet. They throw no shadow and lay no depth first. The hospital is about 34,000 faces of it, the shop 10,000.
- *The bench* (`tools/lastframe/forge.py`): what the kit is modelled with. `pipe` is round tube along a path, bent round its corners the way a bender leaves it; `soft` a padded slab with a crown, a sag, tufts, lumps and any fold you give it (mattresses, pillows, a body bag, a wrapped pallet); `drape` is Blender's own cloth solver (a sheet tucked on a mattress and let fall over the side); `sheet` a surface from a function (pleated curtains, moulded seat shells, straps); `panel` a box with really rounded arrises; `plate`, `turned`, `loft`, `oval`, `wheel` (a castor in its fork). `finish()` goes over every piece of the kit, old or new: hard edges bevelled where the piece can afford it, normals weighted by face area, so edges turn the light instead of cutting it.
- *The kit, made again* (`tools/lastframe/kit2.py`; `ward_kit.make()` looks there first, and `canon()` folds the seeds of a kind onto a few real variants so they instance). Same names, sizes and origins as before, so no layout changed: the ward bed (enamelled tube frame on castors, laminate boards in bent hoops, a mattress bent at the back rest, pillow, the sheet by the cloth solver, side rails, a winding handle), patient trolley, bed curtains on a hung track (pleated, bunched, torn), drip stand with its bag and line, folding screen, lockers with real doors, beam seating with moulded shells, bedside monitor, crash cart, clinical basin with its trap, drinks machine, gas cylinders and their trolley, site light, theatre lamp, body bag; and for the shop the till lane, shopping trolley, timber pallet, pallet racking (slotted uprights, stepped beams, guards), the roof joist with its cable tray, cross-broken duct on trapeze hangers, shelving and end caps (slotted posts, gusset brackets, ticket rails), the freezer bank (framed glass doors, bar handles, wire shelves), the chest freezer islands (a moulded tub, sliding lids) and the security pedestals at the door (`taggate`, a kit piece now instead of three slabs); cast-iron column radiators everywhere. The kit's dark glass (`lfglassd`: freezer doors, screens, the drinks machine) is glass you see through, where it used to be drawn as a lit room behind a window. The hospital's kit is no longer flat colour: paint, enamel, vinyl and linen come from scans through `TRIPLANAR` (`rough_linen` is new), and cloth is drawn from both sides.

Cost, measured: a frame is about a fifth to a third more triangles than before (hospital 3.6 to 4.4 million over all passes, shop 1.9 to 2.6) for 2 to 8 % more draw calls, and the frame rate measured back to back with the old build on the same warm laptop is the same within the noise, because tube, wire and rod (`userData.fine`) are drawn once, in the picture only. Tools: `build.sh ward|store OUT [SIZE] [SPP] [PORT]` is the whole build in one command (`KIT=1` rebuilds only the kit against an earlier bake: no light bake, under a minute); `kitview.py OUT.png kind ...` renders kit pieces on their own; `shots.mjs` takes clean stills with the body and interface hidden; `fps.mjs` counts real frames at a laptop's size; `load.mjs` counts triangles and draw calls per view. A change to `arch.py` or a layout needs a bake (a quick one is `build.sh ward OUT 2048 24`, five minutes); a kit-only build after a change to the shell would pair the new geometry with the old lightmap, so bake.

Rebuild: `python3 tools/lastframe/fetch.py`, `cd tools/lastframe && python3 means.py`, then `blender -b --python tools/lastframe/bake.py -- --size 4096 --samples 160 --out /tmp/lf_final --props` (about 12 minutes on the M1), `blender -b --python tools/lastframe/denoise.py -- /tmp/lf_final` and again with `lightmap2` after the folder, `python3 tools/lastframe/pack.py /tmp/lf_final --tex`, `blender -b --python tools/lastframe/gear.py -- public/lastframe/gear.glb`, and with `npx vite --config vite.stable.config.mjs --port 5281` running, `node tools/lastframe/volume.mjs 5281`.

Netcode (`net.ts`, `match.ts`, `game.ts`): the host's browser runs the match and the bots over PeerJS. Everyone moves themselves and calls their own hits (shooter's advantage); the host keeps health, scores and doors. Tests: `tools/lastframe/net.mjs` (two browsers), `play.mjs` (`AUTO=1` plays a match), `realinput.mjs` (real clicks and pointer lock), `physics.mjs` (props, bodies, doors, glass, a frag, a vault), `scene.mjs`, `tour.mjs`, `body.mjs`, `perf.mjs`.

**Breach and Hold, and everything under it (November 2026).** The game is now an attack-and-defend game first: the new mode is the default, and the shooting, the bots and the rules under every mode were rebuilt for it.

- **The mode** (`siege` in code, "Breach and Hold" on screen): one side is given a room and 28 seconds to get it ready, the other is held where it stands until the clock goes. Three minutes, one life, a round in the head ends it. The attackers win by leaving nobody to stop them or by standing in the room unopposed for 9 seconds (it runs into overtime if they are in it when the clock ends); the defenders win on time or by killing them all. Sides swap every round, the room changes every round, first to 4. Rooms are picked from the map's own (`SIEGE_ROOMS` in `match.ts`): a room qualifies if it has two or more doorways that take boards and is one connected space (more than a dozen on the hospital, 5 in the shop). No bandages and no bleeding in this mode; nobody can be hurt during the preparation, and a person defending is kept within 20 m of the room until it ends.
- **Barricades** (`fort.ts`): every doorway with nothing hung in it (`openings` in map.json, written by `pack.py`) can have boards nailed across it by holding F (1.6 s). A barricade is six boards, each its own collider: a board stops a body, costs a round some of its punch, takes two rounds to break (one from the pump gun or the bolt rifle), and goes on its own, so a barricade is shot into loopholes. A boot (Z) takes the three lowest out. Attackers carry two breaching charges (hold F on the boards, 1.1 s, 2.6 s fuse): all six boards, a blast into the room and a flash for whoever stood behind them. A body gets through once the lowest five are out.
- **Shooting**: recoil is a fixed pattern per weapon (`pat` in `WEAPONS`, read by `recoilAt`), the same climb and wander every burst, so it can be learned and pulled against; about half of an automatic's climb comes back on its own, nearly all of a single shot's. A burst gathers spread (`bloom`), the sights take the weapon's own time to come up (`adsT`: pistol 0.2 s, carbine 0.3, bolt rifle 0.42) and the hip is much wider than it was. Damage is `hitDamage`: any round in the head kills, limbs take 0.75 to 0.8, the carbine is three to the body, the bolt rifle one to the chest.
- **Bots** (`bots.ts` rewritten, `tactics.ts` new): three layers. Orders from a commander per side; with no orders, habits (stay with a partner, go where the side last saw someone, stop and cover a noise before walking into it); and the fight, which outranks both (bursts sized to the range, leaning out of cover, off the line when hit or empty, rounds through the corner someone went behind, a detour instead of the doorway being watched). What one bot sees its whole side knows (`Match.intel`), and that, not the enemy's true position, is what they walk toward. In the new mode the commander has the defenders board the room, then anchors each take a corner that watches a different doorway with their lights off while one or two roam out on the attackers' way and fall back late; the attackers split between the two doorways farthest apart, stack beside them, breach (a charge, or boots), toss a flash round the frame and go in on the bang, and rush when the clock is short. Two sides stuck in the room without a shot go looking for each other.
- **Found on the way**: `Nav.nearest` only looked in the 4 m cell a point was in, so near a cell line it could return a point on the far side of a wall, and a bot would walk into that wall for the rest of the round. It now looks one ring further. A bot already walking to a goal keeps its way instead of planning again every second (two ways of nearly the same length used to take turns).
- **Tools**: `tools/lastframe/siegesim.mjs PORT map rounds` plays bot-only rounds as fast as the machine will (30 rounds in under a minute) and prints who won, how, and anyone who stalled; `siegewatch.mjs` the same in real time with pictures; `siegeshots.mjs` stills of a barricade whole, holed, charged and blown; `eval.mjs PORT map script.js` runs a script in the loaded game. Over 60 simulated rounds a map the attackers win about 4 in 10 on the hospital and 6 in 10 in the shop; a bot-only round lasts about 45 seconds after the preparation.
- **Not in it** (as first shipped; the next paragraph is what was built after): cameras, walls that can be reinforced or blown through, kits with their own gadgets, a downed-but-not-out state.

**Walls, kits, cameras, the floor (November 2026, second pass).** Everything the first pass left out except drones, which stay out.

- **Walls** (`walls.ts`): any stretch of stud partition (the `wall_int` colliders, 14 cm) with room to stand on both sides can have a doorway-sized piece blown out of it: an attacker holds F on it for a charge (1.6 s, the same charges as for doors), a defender holds F to bolt a steel sheet across it from the inside (2.4 s, two sheets each), and a sheeted wall takes no charge. Nothing was baked for this. The hole is cut out of the building's own meshes when it happens: every triangle of the shell, the joinery and the merged copies the shadows and the depth pass draw from that lies in the wall's thickness is clipped against the rectangle, the remainder is drawn from a small patch with the lightmap coordinates it always had, and the collider is split the same way. The studs, the torn edge of the board and the rubble are modelled per hole; the walking graph gets a link through it; all of it is put back at the start of the next round.
- **On the floor**: a hit that would kill, other than to the head, puts you down instead, once a round: 24 seconds to bleed out, crawling, no gun. A teammate holds F for 3 s to get you up at 35 health; anybody can finish you. A side with nobody standing has lost. Bots drag themselves toward their own side, pick each other up when the other side cannot see the body, and shoot the standing before the fallen.
- **Kits**: one for the rounds you attack and one for the rounds you defend, picked beside the weapon. Attack: Breacher (four charges, set in half the time), Scout (X pushes a scope through a barricade; what it sees is marked for the whole side; three flashes), Point (one boot takes a whole barricade). Defend: Fortifier (four steel sheets, boards in half the time), Trapper (hold X in a doorway for a tripwire, three of them; it goes off under the first attacker through, or can be shot off), Medic (revives in half the time to 65 health, and carries the bandages nobody else has in this mode). Bots each have their own and use them.
- **Cameras** (`gear.ts`): up to four a round, placed by the match high on a wall looking at each way into the room. Defenders look through them with B (click for the next one); bots on the defending side are told who walks past one; attackers shoot them out, and bots do.
- **Pacing and balance**: attackers now form up out of sight of the room and move on it together, wait at the opened doorway before going through, boards take four carbine rounds each, anchors stand where the corridor cannot see them, and a room only counts if it has no way out that boards cannot close. Over 60 simulated rounds a map after these changes: about 70 seconds a round after the preparation (it was 45), attackers winning about 6 in 10 on the hospital and 5 in 10 in the shop, about 1 round in 9 going to the clock. With bots alone no round has yet ended on the secure bar.
- **Checked**: `netsiege.mjs` plays host and guest in two browsers (same room, boards, cameras, sheets and wires on both; a wall charge blows the hole on both; the guest goes down and is got up); `gearshots.mjs` and `scopeshot.mjs` take the pictures; the other five modes each played 45 s with the automatic player without an error.


**Finish (November 2026, third pass).** What the second pass left rough.

- **On screen**: each side is a row of marks at the top (standing, on the floor, gone); the kit and what is left in it sits by the ammunition; what can be done here is a key cap and a word with a real bar under it while it is being done; on the floor there is a bar for the bleeding and the name of whoever has started getting you up (`lift`), and the fallen of your own side are marked through walls with their seconds; a camera frames its picture and the scope looks through a round mask. The kit pickers only show for this mode.
- **The plan** (`tacmap.ts`, M): the floor the room is on, drawn from the building's own colliders, north up: thin walls pale, boarded doorways barred, your side as dots, whoever the scope marked in red, and for the defenders their own steel, cameras and wires. The side breaking in gets it by itself for the wait before the round, instead of a wall to look at.
- **In the building**: boards go up one at a time with a nail each, and come off as two halves that fall the far side of whoever did it (`Phys.drop`); a charge is a modelled frame of cutting strip with a firing box whose timer speeds up; a wall throws its board across the floor when it goes; a steel sheet is a braced frame swung up against the wall and drilled in; a camera dies with a crack.
- **Bots**: the roamer no longer stands on the attackers' road. It waits somewhere the road cannot see and comes at their backs, the bold ones when the room is first worked on and the patient ones once the attackers are inside it. A group comes through a wall whenever the room has one to come through (4 in 5). Whoever is still on the floor when a round ends counts for whoever put them there.
- **Numbers** over 90 simulated rounds a map after this pass: attackers win 52% on the hospital and 51% in the shop, and a round runs about 65 seconds after the preparation. In the last 60 rounds on the finished code 5 ended on the bar (now 7 seconds) and none on the clock (4 of the 120 before that did); the rest were eliminations. A wall is blown in about 1 round in 7 and a wire goes off in about 1 in 9.

**Playing with friends, and bots that carry themselves like people (November 2026, fourth pass).**

- **Where everyone is** (`game.ts`, `remoteState` / `moveActor`): every position sample now carries the time it was taken, on the sender's clock. Each browser works out how that clock sits against its own from the quickest arrivals, throws away the same sample sent twice (the host passes people on 30 times a second whether or not a new sample has come, which used to show as a stutter) and anything that was overtaken on the way, and draws each person two samples behind what has arrived, more on a line that wobbles. With nothing newer to hand it carries them on for up to 140 ms and then eases to the truth; someone put down somewhere new is put there, not slid there, and what their own machine still says about where they fell is ignored until it catches up.
- **The match does not stop for the host** (`stepMatch`, `unseen`): it runs on wall-clock time in steps no longer than a thirtieth of a second, so a slow frame on the host is not a slow second for everyone, and when the host's tab is not being drawn (hidden, minimised) a worker's timer keeps the bots, the clock and the positions going. Clocks are set to the host's every two seconds.
- **Coming and going**: someone who leaves is replaced where they stand by a bot with their health, score and place (`Match.removeHuman`); someone arriving in the middle takes a bot's place the same way (`seat`), and only once their location has loaded (hello, welcome, ready), so the bot plays on until they are really there. They are then told how things stand, alone: the round, the room and what has been done to it, lamps shot out. A match started while a guest is still loading is no longer missed by that guest: what the host said is kept and heard in order. Ten people to a room.
- **The line itself** (`net.ts`): a send on a closing channel no longer throws into the frame; a dead line is noticed by the connection itself (out of touch for seven seconds) with 45 seconds of silence as the backstop; one bad message cannot stop the match. `?net=lag,wobble,loss` makes a browser's own sending bad on purpose. The free relay server this used to name has stopped answering (`turncheck.mjs` asks it) and is gone: two people both behind strict routers cannot connect, and are now told so in words.
- **Checked** by `netsoak.mjs`: a host and two guests on bad lines (up to 220 ms of lag with 120 ms of wobble and a fifth of position packets lost, the host's own sending bad too) play each other and the bots. What each is shown is within about 1 to 5 cm of where people really were once the delay is taken out, nobody jumps on screen, and all three agree on round, score, roster and clock at every check; then the host's tab goes unseen for 8 s (bots and clock carry on), a guest closes the tab (a bot takes over), another arrives mid-match (takes a bot's place), the host calls a rematch, and the host leaves (guests are back at the menu and told why). Both maps, Team Fight and Breach and Hold.
- **Bots** (`bots.ts`): the orders, habits and fight layers are as they were; what is new is the body under them. *Hands*: the sights are swung by a spring, so they speed up, slow down and settle, with a little overshoot for the clumsy ones; the aim wanders about the point it is held on and every round kicks it. *Eyes*: a bot aims at where it believes someone is, which trails the truth by 85 to 245 ms and only partly leads them, so changing direction gets you ahead of it; someone at the edge of its view takes a moment to notice, longer far off and standing still; walking, it looks as far down its own way as it can see, glances into openings it passes, and holds its sights on the corner someone its side knows about would come round. *Legs*: it walks at the furthest point of its way it can reach in a straight line instead of square by square, runs between places when nobody it knows of is near and walks the last steps to a watched corner, plants its feet to shoot at range and keeps moving close in, and with a corner to hand it fights from the corner: out to shoot, back behind it to reload, when hit, and between bursts. It leans only when leaning keeps its body behind something. Each bot is its own mix of steady hands, quick eyes, care and nerve around the level the match is set to.
- **Measured** (`siegesim.mjs` now prints how they move and shoot): turning at a perfectly constant rate was 63% of all turning and is 10%; attackers win 46% on the hospital and 54% in the shop over 24 rounds each; a round runs about 68 s; no bot stalled in 48 rounds; first shot comes 0.20 / 0.43 / 0.9 s after first sight (quick, usual, slow). `bottrace.mjs` draws a round from above with where each bot looked, `botpov.mjs` keeps frames from the camera that rides with a teammate.
- **Also fixed**: the picture broke up into blocks for as long as you watched a teammate after falling (the dying feed's effect never stopped).

**Hands, gun and floors (November 2026, fifth pass).**

- **The wearer's own arms** (`tools/lastframe/arms.py`, `armtex.py`, `soldier.ts` `armsMesh`): in first person the avatar's arms are swapped for a made pair on the same skeleton: a sleeve and a glove as separate shells, cut where the avatar's cuff is, the sleeve subdivided and pushed into real folds, the glove with stretch back, suede palm, knuckle guard, seams and a wrist strap. Blender bakes position, normal and occlusion; `armtex.py` (numpy only) writes colour (alpha marks the cloth the side's dye goes over), normal and occlusion/roughness at 2K. `dumparms.mjs` dumps the avatar's arm geometry the build starts from. Rebuild: `blender -b --python tools/lastframe/arms.py -- assets-src/lf/arms public/lastframe 2048`, then `cwebp` the three PNGs to `public/lastframe/arms_{c,n,orm}.webp`. Without the files the avatar's own arms are drawn as before.
- **What the gun reflects** (`envcube.ts`): a 128 px cube of the room from where the wearer stands, one side redrawn every few frames (4 on High, 10 on Low), sampled by roughness on the gun and, faintly, the gloves. The gun's finish was re-tuned for it (matte, roughness at least 0.5 on the made guns): it picks up the strip lights and windows without going glossy.
- **Changing a magazine** (`player.ts`): the gun rolls over so the well faces the support hand; that hand leaves the fore-end, draws the magazine and drops it, goes to the belt, brings a full one up, seats it, comes up to the bolt catch and goes forward again. The magazine is wherever the hand has it (`Soldier.supAt` / `supK`). Shells and single rounds are as they were.
- **Polished floors indoors** (`lighting.ts`, `post.ts` `Planar`, High only): the street's mirror pass now lies in the floor the wearer stands on when they are inside, and floors with a finish under 0.85 rough, within a few centimetres of that height, show the room in it. Other storeys are untouched.
- **Looking at it**: `tools/lastframe/fpshots.mjs PORT OUT weapons [map]` (stills at a forced tier; `PRE`, `ONLY`, `AT`), `tools/lastframe/fpanim.mjs PORT OUT weapon fire,reload,walk,run,swap,ads` (the game stopped and stepped by hand, a sheet per sequence).
- **Tried and taken out**: a trigger finger laid along the frame (on this rig the hand wraps the grip from the other side and the finger stood out sideways).

**Guns, people, and what a shot does to the gun (November 2026, sixth pass).**

- **The carbine is a new model** (`tools/lastframe/guns.py`, about 30,000 triangles in the wearer's hands, `carbine_lo` at 5,000 in everybody else's: `gunDetail` in `soldier.ts` picks): an eight-sided handguard with slots cut through it and the barrel and gas tube seen inside, toothed rails, an ejection port with a bolt carrier that runs back with every shot (`carbine_bolt`), forward assist, charging handle, selector, bolt catch, magazine release, pins, an open magazine well, a raked grip, a skeleton stock on its tube, folded sights, a tube red dot with turrets, a weapon light, a caged muzzle. To no maker's drawing. The pump gun gains a shell carrier with five rounds in it. The builder has a lathe, cross-sections, and boolean cuts now; the bake is colour (finish, edge wear, its own shade), roughness and metal in one picture each at 2K. Build: `blender -b --python tools/lastframe/guns.py -- OUTDIR`, then copy `OUTDIR/guns.glb` to `public/lastframe/`.
- **Firing** (`player.ts`, `KICK`): a shot now drives the gun straight back and throws the muzzle up in the same frame, and lets it down on a spring (carbine 2 cm and a degree, pistol a 9 degree flip, pump gun and bolt rifle 6 cm and 5 to 8 degrees; less down the sights). It is only what is seen: `barrel` is taken before it, so the spray is what it was. The support hand goes back and forward with the pump (`Soldier.supAt`); the firing hand leaves the grip for the rifle's bolt (`Soldier.gripAt`, `Gun.actionGrip`).
- **People**: everybody wears the made sleeves and gloves now, on a tenth of the mesh (`tools/lastframe/armslod.py` writes `arms_lo.bin/json` from `arms.bin`; the body's own arm triangles are dropped only where all three corners are arm). Kit has its colour back: a bevelled box in `gear.py` lost its shade and came out black, which was every pouch; the search team's kit is navy a tone off their overalls, the crew's is coyote webbing. The crew's cap is a ribbed knit pulled down to the brow, their scarf has a hem under the jaw, the chest light's glow is half the size, and a gun across the room takes a quarter of the reflection it takes in the wearer's hands.
- **Looking at it**: `tools/lastframe/people.mjs PORT OUT [map]` (three of each side in a row, `AT=x,y,z,yaw`, `TIER`), `fpanim.mjs` sequences `burst`, `shot`, `adsburst` and `MAG=n`.

- **After that pass**: the flash of a shot is lit from a metre out in front of the muzzle, where the burning gas is (`Game.muzzleLight(p, k, dir)`, stopped short of a wall), and a little dimmer: whoever fires is no longer bleached white by their own gun, in their own view or anybody else's. The search team's vests carry a pale placard on the chest and across the back with a bar of tape where the lettering was (`gear.py` marks those faces by moving their weave 4096 squares along; the shader in `gearMaterial` draws them). Every kit piece has its own shade again: the bevel in `gear.py` wiped the tag flag that said which faces were new, so every box was painting the whole part. `people.mjs` with `FIRE=1` adds a frame-by-frame sheet of one of them firing.

**A round, start to finish (November 2026, seventh pass).** For the two games played in rounds, Breach and Hold and Last Team Standing.

- **The briefing** (`Hud.card`, `.rcard` in `ui.css`): a round opens on a card instead of a line of text: the round, which side you are on, the room, both sides' rounds as marks and as a score, and what rides on it when something does (match point, their match point, the last round). In Breach and Hold it is also where the kit for the round is chosen: the side's three are on it, `1` `2` `3` pick (`Game.pickKit`, only while the round has not started; the choice is remembered). Every round after the first opens on a cut from black. A kit now brings the grenades its note promises: the scout three flashes, the point man a second frag (`Game.applyKit`; a person always spawned with one of each).
- **The wait**: attackers are no longer rooted to the spot for the 28 seconds: they may walk `STAGE_LEASH` (7 m) from where they were put, with the gun safe (`Player.safe`: nothing fired, nothing thrown). The last three seconds before the word are counted in, large, with a tick each.
- **While it runs** (`Hud.roundWatch`, worked out on every machine from what it already knows): a line under the clock when a side is down to its last one ("Last one standing, 1 v 3", "One left", "One on one"), at a minute, thirty seconds and ten, and at overtime; the clock goes red and ticks for the last ten, and reads OVERTIME when it has run out with the attackers in the room.
- **How it ended**: the host keeps what each player did in the round (`Match.rs`: put down, damage, picked up), the last one to fall and whether a side came down to one, and sends it with the `between` phase (`mvp`, `tag`, `tagN`, `rs`, `last`; `Match.roundReport`). The card says won or lost and why, the new mark on the score, who stood out (an ace: all of them; a clutch: the last one up against two or more; nobody lost), what you did, who put down whom to end it, and which side you are on next. A round that ends with someone falling ends slowly: the picture runs at 0.38 of its speed for a second and comes back (`Game.slowT`; the match itself and the clock everything shares keep real time). There are now 8 seconds between rounds (`BETWEEN`), and the card sits over a lost feed, so whoever was out of the round sees it too.
- **The report** at the end of the match has every round on it: who took it and how.
- **Sounds**: `Audio.tick`, `roundEnd` (the squelch and two notes, up or down), `alone`.
- **Looking at it**: `tools/lastframe/rounds.mjs PORT OUT [map]` (`MODE=siege|rounds`) steps a whole seven-round match by hand with the bots held still, puts people down to make each thing happen, and keeps a picture of every beat: briefing, kit change, the wait, the count, the word, down to one, the clock, each kind of ending, being out and watching, match point, the last round, overtime, the report.

## Tracksmith

**▶ https://reidwcoleman.github.io/ApexGP/tracksmith.html**: a low-poly stunt time trial with a track
editor (`src/tracksmith`). Original name, car, tracks and art.

- **Handling** (`sim.ts`, `tools/tsfeel.mjs` prints it in numbers): 0-100 in about 2 s, 238 km/h flat
  out. Space drifts: the nose swings in, the speed carries round, and letting go pays a boost.
  At 170 km/h a 90 degree drift takes 0.64 s against 1.36 s on grip. Landing straight gives a kick.
  In the air, steering yaws, brake lifts the nose, Space drops it.
- **The look** is made in Blender: `tools/tsexport.mjs` writes each piece's centre line (the frames the
  collision mesh is swept on), `blender/tracksmith/kit.py` models the pieces along them and bakes
  ambient occlusion into the vertices (`public/tracksmith/kit.glb`), `sky.py` renders a 360 panorama per
  theme in Cycles and `cards.py` renders the campaign cards. Re-run `tsexport`, then `kit.py` and
  `cards.py`, after changing a piece or a built-in track.
- **Barriers**: every road has a wall down both sides and the start has one behind it (`pieceWalls`).
  They are a collision mesh of their own in a group the wheel rays skip, so the car can't climb them.
  A hit under about 40 degrees sends the car on along the wall (`touch`, `settle`, `scrape` in sim.ts):
  a 15 degree scrape at 200 km/h keeps 191 km/h, 30 degrees keeps 157. `tools/tswall.mjs` prints these
  and drives each special piece. The ground is out of bounds: 0.45 s on it, or 1.3 s stuck on the roof
  or a wall, puts you back at the last checkpoint, straight and mid-road at the speed you crossed it.
- **Stunts**: helix (a full climbing circle, six levels), corkscrew, steep banks, sweepers, lane shifts,
  crests, big drops, tunnels. `volume()` gives the cells a road really passes through, so other road
  can run through a helix's box. On loops and corkscrews `loopGuide` also rolls the car with the road
  and holds it off the walls. A climb throws the car at speed: leave a flat run before the next turn.
- **Tracks**: 18 in the campaign (`base` starts one up in the air). Banks tilt about their
  centre line, so they need a level of air (`minLevel`). New pieces go on the end of `PIECES`: share
  codes store a piece by its index. The kit is packed for the game (see `KIT` in common.py). `tools/tsbot.mjs --ghosts` times every track and writes the author
  ghosts you race until you have a best of your own.

## Far Afield

`farafield.html`, `src/farafield/`. An original where-in-the-world game: you stand inside a real 360°
street-level photo, look around (drag, A/D, wheel/pinch zoom), walk up the road (arrows on the road, W/S),
then drop a pin. Modes:

- **Classic**: five rounds, up to 5,000 each (`5000·e^(−km/scale)`, scale 1,490 km for World, smaller per
  region). World, the regions with at least 12 places, and the **Daily Trip** (seeded by the date, the same
  five for everyone). "On fire" counts rounds of 4,000+ in a row.
- **Duel**: a ladder of five rivals (`RIVALS` in geo.ts, Pip → The Atlas), 6,000 health each; the closer
  guess deals the points difference as damage, ×1 for four rounds then +½ a round. A rival "guesses" after
  their think time (their pin is the real spot plus a log-normal miss around their median, or a near-nail),
  and then you have 15 s.
- **Country Streak**: name the country (the pin picks the country under it; `countries.ts` reads
  `public/farafield/countries.json`, Natural Earth 1:50m packed to 0.1° steps, ~70 KB gzipped, loaded only
  in this mode). One miss ends it.
- **Play with friends** (`net.ts`, PeerJS like the other online games): one browser makes a room (a 4-letter
  code; the invite link goes through the front page, `inviteLink({ff})`, and `?ff=CODE` joins), the host
  picks places / rounds / timer. Everyone plays the same place at once; the first guess gives the rest 30 s;
  the host collects the pins and sends them round, and every screen scores them the same way. The reveal
  shows every pin (tagged, in the player's colour) with a round board and running totals; then a podium.
  Up to 8. Dev only: `?host=CODE` opens a room with a fixed code, so a second test browser can join it.

- **Challenge links**: the end of a Classic trip makes a link (`?ch=`, through `inviteLink`) carrying the five
  place ids, your pins, points and the moving rule; a friend plays the same five and sees your pin and score on
  every reveal, then who won. **Battle Royale** (a room setting): 3 lives each, the worst guess every round
  loses one (ties all lose one, nobody if everyone ties), last one standing wins; the host sends `final` so
  everyone sees the podium.
- **Moving** (settings, and per room): Walk, No moving (turn and zoom), or NMPZ (one fixed view: `pano.frozen`).
- The round: status bar top right (map, round, score; the timer beside it), controls bottom left (a compass
  needle that faces north on click, zoom, Undo a step (Z), Back to the start (R) with the step count). Walk by
  the road arrows, W/S, or a click anywhere on the road within 45° of an arrow (a ring follows the pointer on
  the road); each step glides (the old photo slides back past the camera while the new one settles). A round
  starts facing along the street towards a step there is. A perfect round (4,990+) gets a stamp and confetti;
  result cards show the photo.

Every point is XP (`levelOf`: level n needs 2,500·n(n+1)/2); every country you're dropped in stamps the
passport (gold for 4,500+). Save: `localStorage` `farafield.v1`. `?spot=<id>` starts a Classic trip there.

- `pano.ts`: the viewer (one inside-out sphere), a 1280 px copy first and the 3840 px one when it arrives,
  road arrows (three.js chevrons, raycast picks), a cross-fade per step, and a compass: each walk step's
  heading is the direction of travel, which is where the middle of its photo faces.
- `map.ts`: the camera, input and overlay are the game's own (drag with a fling, wheel / pinch /
  double-click zoom around the pointer, wraps sideways; pins, other players' tagged pins, answer flags,
  guess lines, country tints); under it MapLibre GL draws OpenFreeMap's vector tiles (no key), names in
  English where OSM has them, POI icons off, following the camera (MapLibre zoom = ours − 1). Without
  WebGL it draws OSM raster tiles itself. The whole-world view frames 58°S–75°N. The round's map card has
  a full-size mode (F). Note: MapLibre's CSS makes its container `position: relative`; ui.css overrides it.
- Photos here: the round's strip of every photo along the street (the walk file), click to jump.
- Photos: Wikimedia Commons' Mapillary imports (CC BY-SA, credited on each result card), hotlinked from
  `thumb.wikimedia.org` / `upload.wikimedia.org` (CORS open; a thumb URL is the md5 of the file name).
  The pool is `public/farafield/locations.json`, made by `node tools/farafield/curate.mjs [samples]` (random
  samples, one per sequence, a per-country cap; a rerun grows the pool and marks the new ones),
  `python3 tools/farafield/review.py <cache> <out>` (contact sheets of the new ones; bad ones go by pageid
  in `tools/farafield/reject.json`), `node tools/farafield/neighbors.mjs` (the walk around each place:
  the frames before and after it in its sequence, 10–120 m apart, up to `EACH` (16) each way, into
  `public/farafield/walk/<id>.json`). Every shipped place can be walked: `build.mjs` keeps only places whose
  walk has 4+ photos (`ALL=1` keeps the rest, to hand new places to neighbors.mjs first). Sequence ids sit in
  titles five ways (`seqOf`). Random samples land on the same long drives again and again, so
  `urbanpick.mjs` spaces places (`SPACE`, degrees) and caps each country (`CAP`, `CAP_BIG`, tiny territories 8).
  Reviews drop photographers whose cars carry a give-away (Route 66, "360 SA", "Georgia", a lettered India
  car) wholesale. Place names come from the nearest town or city in GeoNames (`tools/farafield/cities.json`,
  cities15000, CC BY 4.0), not Commons' categories (uploaders file them wrong).
  Commons' 360° imports are long-tailed: a few long-lived drives per city (Paris: 808 photos, 3 drives), so
  more searching finds little. `citysearch.mjs` (search within 8 km of each city of 250,000+) adds the odd
  one. The second source is **Panoramax** (panoramax.xyz, the open federated street imagery, CC BY-SA, no key,
  CORS open; strongest in France, Belgium, Spain, Japan): `node tools/farafield/panoramax.mjs <cities15000.txt>`
  searches each city's 360° photos (`filter=field_of_view=360`), keeps up to 3 a city 1.2 km from everything,
  walks each along its own sequence (a bbox search scoped to `collections`, ordered by rank) and centres the
  place in its walk; places go to `pmx.json`, `ml/urban.mjs` scores them (on the 2048 px `sd` copy), and
  `build.mjs` adds the ones that pass, at most `PMX_CAP` (40) a country. In the game a Panoramax spot's id is
  its picture UUID; `lowRes` and `thumbOf` derive the `sd` and `thumb` copies from the full image's address.
  Places are towns and cities only: `tools/farafield/ml/urban.mjs` (its own `npm install`: a local
  CLIP model) scores four views of every candidate against street / town / landmark vs motorway / fields /
  forest labels into `urban.json`; `build.mjs` keeps 0.6 and up, with hand calls on the borderline ones in
  `urban_override.json`, and `node tools/farafield/urbanpick.mjs` refills the pool from the most urban
  located candidates.
  and `node tools/farafield/build.mjs`. Commons rate-limits this IP hard (429s, "search is too busy"),
  so the tools use curl, one paced request at a time. The picker art (`public/loading/farafield_hero.webp`)
  is a crop of
  [Mapillary 1329008349193094](https://commons.wikimedia.org/wiki/File:Mapillary_(Hol_Ger)_2024-07-24_14H14M44S000_(1329008349193094_at_182goKXEmPe4JWMLrcIVQN)_taken_with_Arashi_Vision_insta360_x4.jpg) by Hol Ger, CC BY-SA 4.0.

## Muddy Sunday

An original pixel football game (`muddysunday.html`, `src/muddy`): twelve made-up small towns, a season for the Kettle,
and a field that is churned to mud as you play on it. You throw, run, call and play the defense, kick, cover and return
kicks, and run the club between Sundays: squad, contracts and a wage budget, a three-round draft, scouting, free agents,
trades, morale, injuries and six buildings. Pull back to throw (that also snaps it), tap the back to hand off, flick to
cut, dive or stiff-arm. Opponents adapt to the player by default, and the weather and the light change during a game.

- `match.ts` is the football (rules, player AI, ball), with no DOM. `playbook.ts` has the plays and defensive calls.
- `sprites.ts` draws players from posed skeletons, faces, helmets and badges; `field.ts` the pitch, its wear, the stands
  and the town; `render.ts` puts a match on the screen; `scene.ts` the club grounds.
- `season.ts` is the club and the league (saves in localStorage, old saves are carried over), `office.ts` its screens,
  `main.ts` the title, the game's controls and the loop.
- `weather.ts`: a game's fronts, how rain, snow, fog and wind build, the light by the clock; `adapt.ts`: the adaptive
  level (remembered in the settings, leans during a game); `dares.ts`: three side goals a game, paid in money.
- `node tools/muddy/pace.mjs [games]`: stand-in players of three skills; each should settle at its own level and win over half.
- `node tools/muddy/sim.mjs [games]`: computer games, football statistics, anything stuck.
- `node tools/muddy/feel.mjs [plays]`: how each difficulty treats the player, and each defensive call.
- `node tools/muddy/play.mjs [--only offense,moves,defense,kicks,weather,fun,office,phone,full]`: plays it in a real browser with keys, drags and taps.
- `node tools/muddy/hero.mjs out.png`: the games-page picture.

## Deep Cut

`deepcut.html`, `src/deepcut/`. An original rare-answer word game, played as a fishing trip: a prompt ("Name a
fruit"), 25 seconds, and the rarer your (true) answer, the deeper the line goes and the rarer the catch.
`sea.ts` (on `scene.ts`: camera, descent timing, finds, particles) draws the boat with the robot angler and
the water down through the Sunlight, Twilight and Midnight zones to the Abyss; each answer is left as its
catch beside the line. `species.ts`: six rarities (Common, Uncommon, Rare, Epic, Legendary, Mythic) with four
species each, picked by hashing prompt + answer; one canvas routine draws them in the sea and (rendered once
to images) in the page; the Fish Book collects them. Angler levels: every metre is a point. DOM cards on top
(`ui.css`); sounds are synthesized (`sfx.ts`).

- **Prompts**: `bank.ts`, `bank2.ts`, `bank3.ts` (about 300 written prompts, answers most common first) plus
  `HEADS` in bank3: giant categories ("Name any animal", "any food", "a famous person", ...) built from a written
  head and the other lists a rank at a time. `bank4.ts` is generated from Wikidata (CC0) by
  `node tools/deepcut/wikidata.mjs [--cache dir] [--offline]`: about 40 new prompts ("Name a movie", "a
  singer", "a skyscraper or famous tower") and extra answers for about 65 written ones, ranked by how many
  Wikipedia language editions cover each item; `heads4.ts` holds the written "what people say first" heads
  that go in front of the new prompts. Politicians and soldiers are kept out of the sport and music lists,
  species go by English names. `rarity.ts` then cuts every big list into more prompts by rule ("starts with
  P", "ends with E", "exactly 5 letters", "has a Z", "two words long", "a double letter"). About 6,100 prompts,
  80,000 distinct answers (386,000 with the cuts); indexes are built on first play. Answers past a prompt's
  `core` (the Wikidata tail) only count when spelled exactly or one letter off, so typos of common answers
  aren't taken for obscure ones; the prompt's own words ("river") never count.
- **Rarity**: the list order. Share of players = a Zipf curve (exponent 1.4, a tail kept back for unlisted
  answers). Tiers by share: 8%+ (+50 m), 3%+ (+120), 1.2%+ (+220), 0.5%+ (+340), 0.18%+ (+480), rarer (+650).
- **No repeats**: the bank is split for good (FNV hash of the id): two in five prompts belong to the Daily,
  the rest to free play. The Daily walks its pool in a seeded, family-spread order (about 350 days before a
  repeat); each player's day is fixed when first opened (`dailyFor`), swapping any prompt they have already seen. Bottomless and parties pick with `nextFree()`: never a prompt in `save.seen` while unseen ones
  remain, and not from a family (a list and its cuts) seen in the last 40.
- **Matching** (`match`): case, accents, punctuation, leading "the", plurals, a listed name inside a short
  phrase, the first or last words of a longer name ("jacksonville"), keyboard-aware typos (about 30% of the
  letters), a sound-alike key (`sound`: "shiwawa" = chihuahua), a unique prefix of 5+ letters.
- **Party** (online, `net.ts` on `src/core/link.ts`): the host opens a room (4-letter code, invite link via
  `src/core/invite`), up to 8 players on their own devices. The host picks each prompt from its unseen pool,
  everyone answers at once (matching runs on each player's machine, the rank goes to the host), the host
  scores (matching answers get 0) and sends the reveal; the host moves the rounds on. Test:
  `node tools/deepcutparty.mjs [--nortc guest]` (two browsers, two rounds; `--nortc guest` goes through the
  room server).
- **Daily**: seven prompts, Daily #1 = 2026-12-07; a prompt left open by leaving the page counts as out of
  time. Streak, emoji share card. **Bottomless**: until three lives are lost (Common catch or out of time).
- Save: `localStorage` `deepcut.v1`. `window.__deepcut` exposes the prompts, matcher and scene for tests.

## Kitefall

`kitefall.html`, `src/kitefall/`. An original battle royale: forty sailors leap from a sky-ferry on kites onto one
island, scavenge, harvest timber, chalk and copper, build on a 4 m grid, and outlast a closing squall. Its name, island,
cast, weapons, art, sounds and music are its own. Solo against bots, or a crew of up to eight friends by code.

- World: `island.ts` makes the whole island from a seed as data (land, eighteen places, roads, buildings as grid pieces, props,
  loot); `world.ts` draws it, `solids.ts` collides and casts rays, `structure.ts` holds every piece up (what loses its
  support comes down). `piecekit.ts`, `propkit.ts`, `arms.ts`, `lootkit.ts` are the models, built in code with `geo.ts`.
- Lands: `LANDS` in `island.ts` says where the snow, desert, marsh, orchard and crater are; `lands(x, z)` gives how much of each
  is anywhere, and the ground, paint, trees and scatter all ask it. Eight places have a method of their own (`NEW`: frost, souk,
  city, fair, court, marsh, keep, star). Their models are in `landmarks.ts` (`SPIN` = what turns), their walls in `farWall()` in
  `piecekit.ts`. A wall skin must not start with b (that means player-built). Snow is ground painted near white.
- Trade: `trade.ts` has what shops sell (from the seed, the shop and how often it has sold, so every browser agrees), workbench
  prices, what can be eaten and who the captains are. `services()` in `island.ts` stands shops, benches, fires, tonic casks and
  strongboxes about. Captains and guards are actors with `npc` set: they don't count in `left` or `teamsLeft`, and a captain
  drops the key to the strongbox at their `hold`. `Match.bare` is a match without building.
- Look: `look.ts` (one painted material, the sun's shade baked over the island, the air), `nature.ts` (ground, sea, sky,
  grass, leaves), `post.ts`. A 2048 shadow map covers the near 45 m; beyond it the baked shade takes over.
- Finishing: `post.ts` is our own chain in five small passes (contact shade, glow, sun shafts, grade, edges + sharpen), no
  library. Its buffer is allocated once; `scale` is how much of it is drawn, and `govern()` in `game.ts` moves that in small
  steps from the GPU's own timer. Only surfaces within 44 m are shiny (`paint`); far ones are matte (`plain`), and only
  pieces going up or damaged wear the shader that can discard (`fresh`). `warm()` shows everything once behind the loading
  screen, so nothing compiles in a fight. `node tools/kitefall/gpu.mjs [?lean]` times the GPU part by part.
- Houses: every building comes from a floor plan drawn in `plans.ts` (one character a cell); `house()` in `island.ts` turns and
  mirrors it to face the street. Stairs are `straight` or `back` (double-back). `node tools/kitefall/houses.mjs` walks into every
  building without jumping and fails if any floor, room or chest can't be reached: run it after touching plans, pieces or furniture.
- The island is 1,792 m across (`SIZE` in `shared.ts`), twice the area it was drawn at: `K = SIZE / 1280` moves everything laid out on the
  old drawing outward, so new fixed positions are either multiplied by `K` or written in today's metres (as the eleven newest places are).
  `POIS`, `ROADS`, `LANDS` and `BROOKS` in `island.ts` place its 35 places, roads,
  odd countries and streams. Streams: `brooks()` lays each out (always downhill), `carve()` cuts the beds and is run again after anything
  that levels ground, `wet`/`waterAt()` say where water runs, and `makeStreams()` in `nature.ts` draws them. A road crosses on its own
  embankment with a `culvert` prop each side. `doorsteps()` and the door pads in `applyPads()` keep every outside door clear and level.
- Buggies are skiffs with `car: true` (`ways.ts`: `sail()`, `buggyGeo()`, `CAR_SEATS`); `node tools/kitefall/cars.mjs` drives one.
- Emotes: `emotes.ts` lists all sixteen (the list's order is what goes over the network) and holds the ten stepped-out dances as functions
  of time; `Avatar.jig()` performs them. The wheel is in `game.ts` (`strike`, `wheelV`) and `hud.emotes()`.
- The storm: `PHASES` in `match.ts` is [wait, close, radius, damage a second] for each circle; it closes at a walk (about 2 m/s), and a
  full match is some 17 minutes. Its wall is the shader in `fx.ts`.
- Building: `Match.ghost()` decides where the piece in hand goes. Stairs carry on from the top of the flight you're on (or in), a floor
  goes at the level stairs from there would start on, a wall goes in below when you look down off an edge, and looking at your feet
  puts stairs or a floor in your own cell; `seat()` stands you on top of a floor or flight that comes up through you. The numbers are
  `MAT` in `structure.ts`. `node tools/kitefall/build.mjs [url] [--list]` does the drills with the keys: box up, ramp rush with the
  button held, covered push, a 1x1 tower, a wall below an edge. The health of the piece under the crosshair is `hud.left()`.
- A hundred go out on the ferry (`Game.crowd()`: `prefs.ferry`, else 100, or 60 in lean mode); bots are ids 100 up, `NAMES` in `match.ts`.
- Places that lie close together share one name on the map: `AREAS` in `island.ts` groups `POIS` (nearest first, at most three, one
  town to a district); `areaAt()` names the district under the minimap.
- The cast: 24 sculpts, each its own character (`tools/kitefall/cast.json` says what each wears; `node tools/kitefall/cast.mjs [ids]`
  sculpts them in a few seconds each). New heads, hats, hair and accessories are a few lines of distance shapes in `cast.mjs` (`hats()`,
  `hair()`, the head branches in `sculpt()`). The first eight (`FIRST` in `cast.ts`) load before the quay shows and are everybody's; the
  other sixteen load behind it and are won (pass, feats, `RARE`). Only the first eight have outfits. `prefs.shuffle` wears a different one
  each match.
- The map (`drawMap` in `hud.ts`) is drawn once from the height, tone and splat maps: relief, contours, sea depth, woods as trees, roads,
  roofs; `plot()` adds the grid and the name plates. Cloud shadows are `kfCloud` in `look.ts` (off in lean mode).
- Pass, skins and dances: `progress.ts` holds the season (`SEASON`, `PASS`: 50 tiers at 700 XP), the feats (`FEATS`) and what can be found
  in chests (`FINDS`); nothing is sold. A skin is a sculpt or a sculpt in an outfit (`'juno~night'`): `OUTFITS` in `cast.ts` recolours the
  sculpt's vertex colours, so a new outfit is one line. Dances are `Step` functions in `emotes.ts`; the first 16 are everybody's.
  The lobby (`menu.ts`) has Play, Locker and Pass pages; `kf.menu.go('pass')` turns to one.
- Weapons: every number is in `arms.ts`. `RARITY` is what a better rarity is worth (damage, reload, spread) for every weapon at once;
  `statsOf()` gives the figures the pickup prompt and inventory show. `steady` weapons (shotguns) throw a fixed pattern that ignores
  movement; `first` weapons put a standing first shot dead on. `node tools/kitefall/weapons.mjs [url] [--table]` fires each one at set
  distances and fails if a rarity isn't better, or the shotgun, rifles or long gun stop doing their jobs. Run it after any balance change.
- Camera: `camera()` in `game.ts` sweeps a ball (`Solids.sweep`) out over the shoulder and back, with feelers that see a turn or a
  doorway coming. `node tools/kitefall/camera.mjs [url] [rooms]` spins and runs through rooms and doors and fails if the camera goes
  through anything, the near edge slices anything, or the barrel passes a wall (`Match.muzzleOf`); it also checks the scope, the
  range finder and a 130 m shot. Run it after touching the camera, solids, plans or weapons.
- Edits: `node tools/kitefall/edits.mjs` makes and uses every edit. Stairs `p` + quarters in climbing order, roofs `c` + corner bits,
  slanted walls in `SLANT`, door leaves in `leafOf()` (`structure.ts`); `pre` in `game.ts` holds shapes chosen before building.
- Rooms and lanes: `homes()` in `island.ts` gives each floor of each house a purpose and stands furniture
  (`furniture.ts`) against the walls it really has, clear of doors, stairs, chests and loot; `lanes()` does walls, hedges,
  gardens, flowers and street clutter. They use their own dice, so the island's layout doesn't move. A prop with `on` goes
  when the piece it stands on or hangs from goes. A house wall's `side` says which face is out of doors.
- Keys: `keys.ts` holds every action, its standard PC key, and the player's changes (`prefs.keys`); ask with `this.on('use')`
  (held) and `this.did('use')` (just pressed), and write it on screen with `cap('use')`, never a letter. `lock()` keeps asking
  for the mouse for a moment (browsers refuse just after Esc), and "Click to play" shows when it's loose. Matches go full
  screen so Ctrl (crouch) with W doesn't shut the tab. The games page announces the game once (`#gh-new` in `play.html`).
- Editing: G picks up your own wall or floor; tiles knocked out are bits in its variant (`m` + nine, `q` + four;
  `left()` in `structure.ts` turns them into colliders and `piecekit.ts` into planks). On a ramp, the same key turns it.
- People: `tools/kitefall/cast.mjs` sculpts the cast in `tools/kitefall/cast.json` from distance fields round the Rocketbox
  skeleton (MIT) into `public/kitefall/cast/` (~1 min for all eight; pass names for some). `avatar.ts` plays the mocap and
  poses spine and arms over it. The mixer leaves unmoving bones unwritten, so last frame's posing is undone first.
- Textures: `python3 tools/kitefall/paint_tex.py` repaints CC0 Poly Haven scans (in `~/Kitefall-src/tex`) with a brush filter
  into `public/kitefall/tex_c.webp` / `tex_n.webp`; layer order = `LAYER` in `shared.ts`.
- Rules: `match.ts`. Every shared change is an `Act`: the host applies it and passes it on, a guest asks (`net.ts`). Each
  browser moves its own player (and the skiff they steer); the host runs the bots. One message holds 16 KB, so big lists go
  in slices.
- Crews: `Actor.team` (0 = alone). In a crew, no hp means knocked down (`down`), a friend holds E to help them up, and the
  eliminated leave a pennant that any friend can take to a bell (`ways.ts`) to ring them back. Friends join by a four-letter
  code or an invite link (`core/invite.ts`). "Just us" on one crew is the island to roam, with no squall and no end.
- Bots: `bots.ts` decides, `nav.ts` finds the way (A* made up from the live solids, a small budget a frame). They know only
  what they could see or hear, react late, aim with a hand that overshoots and drifts, and each has a temper (rush, build,
  camp, goof, greed). Solids without an owner (masts, bells) have `ref: null`: never assume one.
- Getting about: `ways.ts` has the ropeways, bells and skiffs. `debris.ts` is the tumbling rubble and bullet holes.
- Hours: `DAYS` in `look.ts`; each match's seed picks one, and `World.hour` moves the sun, repaints the sky and rebakes the
  shade. `kf.hour = n` pins it for tests.
- Progress: `progress.ts` (levels, the day's errands, kites and trails), in this browser only.
- Chromebook mode (`?lean` or `?chromebook=1`): no shadow map, AO, bloom or SMAA, fewer pixels and people, shorter distances.
- Checks (dev server on 5291: `npx vite --port 5291`): `node tools/kitefall/soak.mjs 3 [--lean]` (an autopilot plays whole matches through the real
  code), `node tools/kitefall/net.mjs [--relay]` (two browsers in a crew), `node tools/kitefall/code.mjs
  [live url]` (a friend types the code in by hand), `node tools/kitefall/lands.mjs` (shops, benches, fires, keys, fishing and the rest,
  each really used), `node tools/kitefall/perf.mjs [?lean]`.
  `window.kf` is the game; `kf.hold = true` stops the clock and `kf.frame(1/60)` steps it, `kf.eye = [turn, distance, height]`
  looks at the player from outside, `kf.skip(secs)` runs the bots on undrawn.

## Players' ideas

Players' ideas show on the games page (`#gh-ideas` in `play.html`), read from a gist. `tools/suggestions.mjs --board` (launchd
`com.sportshub.ideas` on the Mac, every 10 minutes, from the copy in `~/.claude/hooks`) puts the clean ones there; swearing, links,
contact details and people's names are held until `--show ID`, and `--hide ID` takes one off. `node tools/ideas-check.mjs` checks the page.

## Passo Nero (`passo.html`, `src/passo`)

A realistic wet-road driving game: five point-to-point races and a lap against seven rivals, or free roam over 16 km of mountain
road with traffic, speed cameras and slides that pay. Everything seen is modelled, grown or baked in Blender
(`tools/passo/blender`, headless `blender -b -P`): `cars.py` (four cars; `designs.py` holds their lines, `carlib.py` the workshop,
`skin.py` the paint masks), `forest.py` (leaf atlas, ground and bark tiles) with `trees.py` (the trees), `props.py` (rails, signs,
chalets), `extras.py` (plates, clouds). They write to `public/passo`.

In the browser: `world.ts` is the map (roads, heights, woods, rails) and answers every "how high, which road" question; `pipeline.ts`
draws a frame (solids, then the wet road reading them for its reflections, spray, TAA with per-car motion, shutter blur, bloom, film);
`lit.ts` is the light every material shares; `sim.ts` the player's car, `rivals.ts` everyone else, `path.ts` the routes.

Checks: `node tools/passo/look.mjs open "auto=1"` then `shot out.jpg` / `seq`, `node tools/passo/drive.mjs` (0-60, braking, grip, and
all five races driven to the flag without a picture), `node tools/passo/perf.mjs`. URL: `?go=roam&s=1500`, `?go=salita`, `?look=notte`, `?q=low`, `?auto=1`.
