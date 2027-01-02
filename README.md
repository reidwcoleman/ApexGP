# APEX GP

A Formula 1 racing game in the browser. Three.js + WebGL2, TypeScript, Vite.

**▶ Play: https://eplnewshub.com/play.html** (the site's front page, https://eplnewshub.com/, is Sports Hub: sports stories + live scores, from tools/news/fetch.mjs and ESPN) (desktop Chrome/Safari/Edge; keyboard or gamepad)

The site opens like a console: logo, the lit stage, press any button, who's playing, then a home screen with one row of tiles, the selected game's art filling the screen and activity cards under it. It's measured off real PS5 footage at 1280x720 (`--u` in `index.html`). The games are **Apex GP** (this racing game), **Boostball** (car soccer),
**Kickplate** (a siege shooter with friends or bots, in a building that comes apart), **Last Bird Out** (a shooter campaign on a freighter at sea: out of the hold, up to the bridge, off the stern by helicopter), **Palmera** (an open-world city sandbox), **Wobble Mania** (a jelly-bean knockout party, online with friends), **Mogul** and **Tracksmith**, and only the game you pick is loaded: the racing game's loader, pictures and bundle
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

Boostball: the skies are Poly Haven's CC0 pure skies (Kloofendal 48d Partly Cloudy, Rustig Koppie, Table Mountain 1, Belfast
Sunset, Wasteland Clouds, Kloofendal Overcast, Overcast Soil, Aristea Wreck; packed by `tools/boost/skies.py`), and the
mountains round Poplar Park are the Teton Range from U.S. Geological Survey elevations and air photographs (public domain;
`tools/boost/range.py`).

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

## Last Bird Out

`lastbird.html`, code in `src/lastbird/`. A single-player shooter campaign, about ten minutes long, aboard the 190-metre freighter *Meridian Star* in the middle of the ocean. You start locked in a container in the hold and have to reach the helicopter on the stern: hold, foredeck, container stacks, crane (with the long rifle), accommodation, a slowed-down breach onto the bridge, and then a run aft while she sinks. (It replaced Flatline, which is in git before 2027-01-01.)

- **The ship** (`level.ts`) is one list of boxes, flights, containers, props and lamps. The physics, the crew's way-finding and the Blender model all come from it. After changing it: `sh tools/lastbird/blend/bake.sh WORK 4096 40` (model, light and the light version together: their UVs belong to each other; `2048 24` for a draft in two minutes). The sky comes from `sky.py`, the worn metal from `wear.py`, the guns, sights and gloves from `guns.py` (`hands_low.py` for the light gloves), the music from `music.py` and the radio voice from `voice.py`.
- **The game** (`sim.ts`, `mind.ts`, `mission.ts`, `kit.ts`, `space.ts`) runs with no picture. `zsh tools/lastbird/bots.sh 3` has five players, from a beginner on Deckhand to a very good one on Captain, play it through and prints where they fell or got stuck; `ways.test.mjs` walks the route and `starts.test.mjs` checks that every checkpoint stands free. Run all three after any change to the level, the crew or the guns.
- **The arms** are built by `sh tools/lastbird/blend/arms.sh WORK` (add `--lite` for the set other people carry and small computers use, then `hands_low.py`): `guns.py` has the shapes, `finish.py` records for every corner what it is made of, whether it is on a real edge and how deep it sits, and `gunMat` in `look.ts` turns that into worn coating, polymer, rubber, wood and steel, with the scratches and grain of `gunmaps.py`. `shots.mjs OUT h_ar s_ar q2_ar b_ar` shows a gun held, aimed, being reloaded and on the bench.
- **Gear about the ship** (`dress.ts`, placed by `DRESS` in `level.ts`): scans from Poly Haven (CC0), made light by `blend/dress.py` and `dress_sheet.py`.
- `ab.mjs` switches the gear, the gun and the picture's passes on and off every other frame to say what each costs.
- **Hold the deck** (`Siege` in `mission.ts`) is the other way to play: endless waves, one of three upgrades after each (`PERKS`). `bots.sh 2 --siege` prints how far each player gets: about wave 5 to 10 on Sailor.
- **Guns** (`kit.ts`): eight of them. Each earns pieces by being used (`PIECES`; kept in `progress.ts`), fitted at the gunsmith, and `spec()` gives a gun's numbers with its pieces on. Where a piece sits on each gun is `BOLT` in `hands.ts`. Four, eight and thirteen in a row earn a scan, a missile strike and a gun drone (keys 3, 4, 5).
- **The sights** (`hands.ts`): the red dot and the holo are worked out as the real ones are, so the mark stays on the target wherever the eye is. The 3.5x and the 8x have a picture of their own in the glass, drawn through a narrow lens; on Low the whole screen zooms instead.
- **The sea** (`sea.ts`): the ship stands still and the sea, the sky and the horizon move round her, which is also how she lists and sinks.
- **Low** (the default on a Chromebook) is another way of drawing (`LOW.on`): no shadows or finishing, light worked out at the corners of things where it can be, a sky folded into one picture, and lighter models of everything. `node tools/lastbird/lite.mjs` makes those (`ship_low`, `crew_low`, `dress_low`): **run it after `bake.sh`, `arms.sh --lite` or `dress.py`**. Edges are smoothed by one look over the finished picture (`Smooth` in `stage.ts`), and `STEPS` is how it gives way: a step is tried, judged by whether the frames came sooner, and taken back if not; a computer that cannot do sixty is given an even thirty, and sixty is tried again now and then.
- Measuring Low: `lean.mjs` (download, memory, draws and triangles), `prof.mjs` (where the processor's time goes), `pixels.mjs` (what the graphics pay), `slow.mjs 6 20` (played live on a processor slowed six times), `pace.mjs` (the speed control on made-up computers) and `versus.mjs PORT PORT` (two builds in the same fight, turn about: the one to trust when this machine is busy). High and Medium give up resolution by themselves when a computer cannot keep up.
- `shots.mjs OUT [name ...]` puts the real game in chosen situations and photographs them, `keys.mjs` plays with real keys and a real mouse, `perf.mjs` times the frames (`--query '&tier=0' --slow 6` for a Chromebook). They want a server: `npx vite --port 5207 --strictPort`.
- Gun sounds are from the Free Firearm Sound Library (CC0, https://opengameart.org/content/the-free-firearm-sound-library). Sky and metal scans are Poly Haven's (CC0). The crew are Microsoft Rocketbox avatars (MIT), recoloured. The voice is Kokoro (Apache 2.0).

## Kickplate

`kickplate.html`, code in `src/kickplate/`. A close-quarters siege shooter, five a side. One side holds two safes somewhere in the building and has 35 seconds to board, bolt steel up and lay wire. The other drives small rovers in to find out where, then breaks in by the doors, up a rope to a window or through a wall, sets its one drill on either safe and keeps it running for 40 seconds. Somebody shot goes down first and can be got up again by a friend.

- **The walls are data** (`panels.ts`): each is a grid of 10 cm cells, two sheets of board with studs between. A hole is cut from its place, size and a seed, so the same blow leaves the same hole on every machine. `building.ts` is the plan, `space.ts` what a body or a round meets, `nav.ts` where bots can walk (made by walking a body about, mended round every new hole).
- **The light follows the holes** (`light.ts`): a half-metre grid of probes, traced ahead of time into `light_<id>.bin` and traced again in a worker (`light.worker.ts`) round whatever has been opened.
- **The match** (`match.ts`, `mind.ts`, `arms.ts`) runs with no picture: the safes, the drill, rovers, ropes, going down and being got up, and everything thrown or stuck up. `tools/kickplate/rounds.mjs 36 0.5` plays 36 bot rounds in each building, shared out between processes, and prints who won, how, how long it took and who got stuck. Bots do about half a person's damage to each other, which is what makes a round last (`hurt`). `ropes.test.mjs` sends a bot up every rope.
- **The picture** (`stage.ts`, `shell.ts`, `look.ts`, `folk.ts`, `hands.ts`, `gear.ts` for safes, rovers and gadgets, `fx.ts`) and the player (`play.ts`, `hud.ts`, `sound.ts`: every sound is made in code; `progress.ts`: level, gun finishes and three small jobs a day, kept on the machine).
- **With friends** (`online.ts`, `net.ts`, over `src/core/link.ts`): the host's browser runs the match. Guests move themselves and see the others 0.1 s late; their shots are judged against where everybody was at the moment they were looking at (`Match.fired`). Walls are sent as blows, not cells. Whoever joins, at any time, takes over a bot, and a bot takes over from whoever leaves. `tools/kickplate/online.mjs OUT [relay]` plays all of it in two browsers.
- **Two buildings** (`building.ts`): Tannery Row, an auction house on a brick terrace, and Pinewater Lodge, by a lake at dusk. A building is data (rooms and their finishes, walls, stairs, furniture boxes, windows, lamps, sun and sky), so everything else works in either. Pick one in the menu, or `?map=lodge`; joining a friend takes you to the one they are in. `node tools/kickplate/rounds.mjs 40 0.5 1 lodge` for bot rounds there.
- **Light** comes in two parts. What the building looks like whole is traced in Blender's Cycles and stored: a picture for the walls, floors and ceilings (`light_<id>.webp`, laid out by `atlas.ts`) and a colour for each corner of the furniture (`glow_<id>.binz`). What a hole changes is worked out as you play, by a grid of light probes in a worker, and added on.
- **Models are made in Blender**: `tools/kickplate/blend/build.sh arms|lite|gear`, and `build.sh all tannery|lodge` for a building's furniture, surroundings and light (`props.py`, `town.py`, `bake.py`; about ten minutes each). `cut` and `bevel` in `lib.py` check their own work, and the packer prints `HOLE` or `LOST` for a mesh that is not whole. After moving a box or a wall run it again, and `pack.mjs` for the probes' first light. The glow file goes with the model file it was baked for: never rebuild one without the other. Surfaces and skies: `scans.py`.
- **Controls** (`ctl.ts`): mouse and keys, a trackpad (a Chromebook's own way: Space fires, E holds the sights up, arrows look too), a touchscreen, a gamepad. All come out as the same named acts, and the prompts follow whichever was used last. Nothing is on Ctrl: Ctrl+W shuts the tab.
- **Low picture** (the default on a Chromebook) is another way of drawing, settled as the page loads (`LOW` in `look.ts`): plain matt materials with the same baked light, lighter models, no effects, and a picture that shrinks a step at a time if that helps the machine keep up. `node tools/cbprof.mjs kickplate --port 5194` measures it.
- **Three games in it** (`MODES` in `match.ts`): *Siege* (rounds, safes, the drill), *Scrap* (straight back in when you die, first side to six kills a head, power-ups in glowing cases, rewards for 3, 5, 8 and 12 in a row) and *Hold out* (everybody on one side against ten waves; kit and friends come back between them, the walls do not, and every third wave ends with a giant). In the last two, health comes back after five seconds. The gun butt at a run is a boot: through boards, a soft wall and whoever is behind it. `tools/kickplate/modes.test.mjs` plays them with bots only, `play.mjs OUT scrap waves` with a player, `online2.mjs OUT` with a friend.
- **Models for the low picture** are the same ones again in a fifth to a tenth of the triangles: `node tools/kickplate/lite.mjs` after any Blender build (`arms_low`, `gear_low`, `props_<id>_low`, `folk_low`, and the surfaces at half size in `low/`). Soldiers are drawn in two pieces instead of nine (`folk.low.ts`), common sounds are drawn once and played back, a shot-up wall is built again a few times a second, and new light is worked in over several frames. `tools/kickplate/book.mjs [load|fight|gpu] [--mode scrap] [--profile]` measures it with the processor slowed six times: a siege firefight went from 23 to 59 frames a second on 2026-12-22, and what is fetched from 12.2 MB to 5.8.
- **Tools**: `*.test.mjs` for the walls, bodies, light and paths; `play.mjs OUT [attack hold down walls]` every mechanic checked and photographed, `live.mjs OUT 70` real clicks and keys with frame times, `cost.mjs` what each setting costs, `look.mjs` pictures from chosen spots, `hero.mjs` the card, `pack.mjs` after changing a building.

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

## Hard Count

Realistic American football (`hardcount.html`, `src/hardcount`): eleven a side, eight made-up clubs, five kinds of weather, you call and play every down on both sides of the ball. Nothing about a play is scripted.

- **How a player moves** (`motion.ts`, `body.ts`): motion matching over captured running, cutting, backpedalling, throwing and kicking (`tools/hardcount/motion.py` packs `motion.binz`). Speed, braking and cutting come from what a man that heavy can push out of grass, less when it is wet.
- **Moves studied from film** (`moves.ts`): the captures have no real sprint, no real pass and no blocking, so all three are posed key by key from footage and laid into the same database. Two blockers locked up loop `drive`, an arm's length apart (`GAP`). A catch is late hands, arms that give with the ball, then the tuck (`Match.gather`); a stiff arm is timed by when he'll be met, and can take a man's feet. Running straight on above 5.3 m/s always uses the sprint, except in a tackle, where short captured strides keep a foot down more of the time (4.3 to 4.7 steps a second, thigh near level, hands from hip to chin); a set quarterback throws with his whole body, on the move only from the waist up. `strip.py film.mp4 out.jpg from to frames` turns footage into a sheet, `film.mjs outdir run,throw,head,side,behind` and `filmstrip.py` do the same for our own men, `gait.mjs` and `tackles.mjs` put numbers beside the real ones. Compare these before changing how anybody moves.
- **How he is hit** (`ragdoll.ts`, `sim.ts`): eleven rigid parts with real segment weights in Rapier. On contact he is handed to the physics with the speed he had; from then on only muscles with a torque limit, legs, hands that hold until the pull is too much, the grass and other bodies move him. His legs are honest too: every push from outside comes from the grass, at a point inside the feet that are down, within what cleats grip and legs can press (about three times his weight). With no foot down there is no lift and nothing to turn him, so balance, saving steps, stumbles and topples are results, not animations. `legs.mjs` runs a man on physics alone at 0, 3 and 7 m/s (at 100 tries a speed about 1 in 100 falls in the first half second, which is as long as the game ever leaves him there unhurt) and then shoves him harder and harder. A tackler sinks with his arms drawn back (`Sim.load`), his arms then shorten until his shoulder is against the man (`SQUEEZE`, the same pull on both); from in front he drives on through, from the side or behind he sits down on him and is dragged. The faster a man runs the less his legs can add. A play ends when a knee, elbow or body touches down. Bodies caught overlapping part slowly (`lengthUnit` in `Bodies`): at the solver's usual speed they were thrown in the air. `tools/hardcount/flight.mjs` checks nobody is.
- **The ball** (`ball.ts`): a spinning spheroid with drag, lift and the turning moment that makes a spiral's nose follow its path and drift; it bounces, hits posts and can be fumbled.
- **The match** (`match.ts`, `plays.ts`, `teams.ts`) runs with no picture. `drills.mjs run|pass 80 1 0.6` measures plays, `games.mjs 3 120 0.6` whole games, `chalk.mjs out.png iz cov3 1 0.35` draws one from above. It is tuned to about 65% completions, 12 to 14 yards a catch, 3 to 5 a carry (use several seeds: one run of 50 plays swings by a third). A defender close to the runner matches his speed and shuts the gap (`pursue`); aiming at a meeting point made him arrive early, stop and be run past.
- **The picture** (`view.ts`, `scene.ts`, `folk.ts`): players, stadium and crowd are built in Blender (`blender/hardcount/*.py`), numbers, names, badges and dirt are drawn in the shader. Hands shut finger by finger round whatever they hold (bent in the shader from the rest pose). The field keeps what happens to it: `Place.tread` presses or tears a wear map that the ground, the blades and the snow all read. Five officials (`crew.ts`) run with the play and signal. Low (the default on a Chromebook), medium and high; the picture shrinks a step at a time to hold the frame rate. Replays are the recorded physics, from whichever side has the clearest view.
- **Interface** (`hud.ts`, `hud.css`) looks like a broadcast: one dark ground, one gold, and the two clubs' colours. An ordinary result slides out beside the score (`low`), a big moment is a band in the club's colours (`band`, thinner while the ball is alive), and every cut to or from a replay happens behind a sweep (`sweep` in `main.ts`, timed by the game's own clock so checks can step through it). Receivers' numbers and colours are the same on the play cards and on the field. `body[data-st]` hides the game's own pieces behind menus. `screens.mjs outdir desk,phone,tall` photographs every screen and `screens.py` puts them on one sheet: look at it after any change here.
- **Sound** (`sound.ts`) is made on the spot: a couple of hundred separate voices are sung into two loops for the crowd. `listen.mjs out.wav` records what reaches the speakers and `listen.py out.wav` says how loud it is, whether it clips and which sounds stand out.
- **Hits**: a blow never counts for more than the speed two bodies come together at (`Sim.knock`); the engine reports huge forces for bodies that are only wedged together.
- **Checks** (dev server on 5252): `play.mjs outdir` plays it with real keys, `inputs.mjs outdir` with a controller and on a phone, `cost.mjs` gives processor time a step (use it, not frame rates, when the computer is busy), `games.mjs` plays whole games (run a few seeds after physics changes: they find crashes), `shot.mjs outdir script.json` takes pictures at chosen moments, `perf.mjs low 6` measures frames at a sixth of the speed, `black.mjs outdir` looks for empty pictures (change the picture's size before drawing, never after), `lab.html` is the tackle bench.
- **Sources**: movement from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, created with funding from NSF EIA-0196217); uniforms cut from Quaternius's CC0 body (the players in them are our own); crowd from Microsoft Rocketbox (MIT); skies from Poly Haven and grass and concrete from ambientCG (CC0).

## The people in the ball games

Every player in Back Iron and Hard Count is the same sculpted human, made from nothing in code (the private repo `humans`), with his own face, build, skin, eyes, hair and beard. No scan or downloaded body is used for skin, faces or hair; the uniforms are the ones described under each game.

- `src/people/people.ts` holds it all. `persona(name, skin, big, strong)` gives the same person for the same name every time, from 24 face sliders and four of build. `People` works out his points once as a match starts (about 1 ms each) and keeps them in a texture, so a team still draws in a few calls. `Locks` draws hair: a raised cap at a distance, real strands for the nearest few (never on Low).
- `public/people/`: `backiron.binz` and `hardcount.binz` (three levels each), `caps.binz`, `strands.binz` (fetched after the game has started), and `m1`/`m2`, the painted face: lips, brows and lashes, beard, hairline, blood, eye shade.
- To rebuild after changing the human or a kit: put the new kit file in `assets-src/people/<game>_kit.binz` (what `blender/<game>/bake.py` writes as `player.binz`), then run `~/Humans/games/build.sh <this folder>`.
- Faces move: `src/people/mood.ts` turns what a player is doing (straining, out of breath, delighted, gutted, shouting, watching) into lids, jaw, brow and lips, with blinks, glances and breathing. Five face shapes live in the nearest level only; the lids are drawn on the ball of the eye; teeth are placed by where the jaw has really gone. `faces.mjs ... 8 faces 3` shows every expression on player 3.
- Checks: `node tools/people/faces.mjs backiron|hardcount <port> <outdir> [low|medium|high]` takes eight close-ups in a real match; `speed.mjs` times a frame against another build; `dark.mjs` looks for black frames.

## Back Iron

**Plays and stoppages, third pass, 2026-12-23.**
- **New for the player**: step back (B, right stick down), a lob to a team-mate near the ring for an alley-oop (R, or Y on a pad), and a floater, which a drive turns into by itself when somebody waits at the ring.
- **Lobs** (`toRing`, `meet`): thrown to a place and a time; the receiver runs, jumps to be there, and has to catch it. **Passes** are gathered from the dribble before they are thrown (`toss`); the ball used to jump up to 1.8 m to the chest.
- **Off the ball** (`offBall`): places are shared out by who is nearest when the ball changes hands, pairs trade places behind a screen every few seconds, passers cut.
- **Stoppages**: the nearest man fetches the ball, bends for it and carries it out (`pickUp`, `carry`); team-mates slap hands (`slaps`).
- **Checks**: `tools/backiron/plays.mjs` counts all of this and every time the ball jumps; `moment.mjs` finds a real one in a match and films it (`node tools/backiron/moment.mjs out oop,steal,block`).

**Players, movement and hall, second pass, 2026-12-23.** Laid beside television and slow-motion film again. `tools/backiron/gait.mjs` puts movement in numbers (lean, hip height, sliding feet, joints that snap); run it after any change to `man.ts`, `match.ts` or the shared engine.
- **Uniform**: vest and shorts are cut to our own body and dropped on it in Blender's cloth simulation (`games/kit_make.py`, `kit_sim.py`, `cloth_attr.py` in the `humans` repo), with baked fold shade and the distance to the nearest hem, which draws the piping. They swing late behind the hips (`Crew.bone`). Tights, sleeves, tape, tattoos, trousers and tracksuits are paint on the skin, packed in one number (`wear` in `crew.ts`).
- **Build**: longer arms and legs, smaller heads (`build.ts`), in the skeleton as well as the drawing.
- **Carriage**: `Man.settle` sets hip height, slope of the back and width of the feet for what he is doing, and pins the ball of each planted foot. Hands travel to what they reach for.
- **A bug worth remembering**: after a jump between captures, `Anim.step` held the new frame to the end of the old clip, a wrong pose for one frame. It was behind most of the jerkiness. Hard Count had it too.
- **Hall**: a seated, darker crowd, courtside chairs, benches in tracksuits, coaches and three referees who work the floor (`staff.ts`), a higher and longer television camera.
- **No black flash**: a new size wipes the picture, so `main.ts` changes resolution before drawing. `tools/people/flash.mjs` checks it; `tools/backiron/nan.mjs` looks for invalid pixels, which the glow would spread over the whole screen.

**Movement, 2026-12-23.** Studied from slow-motion film (a high-speed-camera jump shot, handles, one-foot takeoffs, a rim-camera dunk, defensive slides) and laid beside the game's own strips. Running, driving, spinning and sliding are captured (CMU subject 102 is basketball). The set moves are posed key by key in `src/backiron/moves.ts`: jump shot (three kinds, the arm stays up until he has landed), layup off two steps and a knee, power layup, one- and two-hand dunks, block, rebound, fake, pass, and what players do afterwards. `Man.animate` paces each so that he lands when the physics lands him; `Man.settle` puts hips down and feet apart for ball handlers and defenders; `setHand` turns palms to the ball. The shot timing, ball physics and odds are as before. Film any move with `node tools/backiron/film.mjs out shot,layup,dunk,cross,guard,ft` then `strip.py out strip.jpg`; `sticks.py` draws raw captures.

Realistic five-on-five basketball (`backiron.html`, `src/backiron`): an original game with its own eight-club Meridian League, made-up players, hall and look. Offline, against the computer; keys, touch and gamepad.

- **The ball** (`ball.ts`) decides everything: drag, lift from spin, and contact with friction against the floor, ring, glass and net, at 480 steps a second. No shot is rolled for. Skill, timing, a hand in the face and tiredness only change how fast and how straight it leaves the hand. `tools/backiron/ball.mjs` checks the bounce and shots, `shots.mjs` how often each kind of shot drops.
- **Players** (`man.ts`) move with Hard Count's engine (`src/hardcount/motion.ts`, `body.ts`) over captured basketball (`tools/backiron/motion.py`). A dribble is real: pushed, bounced, met by the hand again, and loose in between, so it can be stolen. `handle.mjs` checks the hand stays on it. Captured jumps have their height taken out; the match gives them their own.
- **The match** (`match.ts`) runs with no picture: spacing, screens, drives, help, box-outs, fouls, free throws, the clocks. `games.mjs 60 0.6 1` plays the computer against itself, `human.mjs` plays your side. Both stop themselves (`CAP=30` seconds).
- **The picture** (`view.ts`, `hall.ts`, `crew.ts`): players and hall built in Blender (`blender/backiron/player.py`, `bake.py`, `tex.py`, `arena.py`), the floor painted for the home club and mirrored, the net bent round the ball. Light (the default on a Chromebook), Good and Best. 
- **Sources**: movement from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, created with funding from NSF EIA-0196217); shoes, socks and headband cut from Quaternius's CC0 body (the players, vests and shorts are our own); crowd from Microsoft Rocketbox (MIT); floor from ambientCG (CC0).

## Muddy Sunday

An original pixel football game (`muddysunday.html`, `src/muddy`): twelve made-up small towns, a season for the Kettle,
and a field that is churned to mud as you play on it. You throw, run, call and play the defense, kick, cover and return
kicks, and run the club between Sundays: squad, contracts and a wage budget, a three-round draft, scouting, free agents,
trades, morale, injuries and six buildings. It plays and looks like the 8-bit football genre Reid asked for (Retro Bowl): the
plays are called for you, the field is the whole screen under one black strip, and the club lives on bright blue
screens of star-rated player cards (`office.ts`, `ui.css`, Press Start 2P), with its own names, teams and art. Pull back
to throw (that also snaps it), tap the back to hand off, flick to cut, dive or stiff-arm. Opponents adapt to the player by default, and the weather and the light change during a game.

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

`kitefall.html`, `src/kitefall/`. An original battle royale: up to a hundred jump from an airship with gliders onto one
island, loot, harvest wood, stone and metal, build on a 4 m grid, and outlast a closing storm. Its name, island,
cast, weapons, art, sounds and music are its own. Solo against bots, or a squad of up to eight friends by code.

- Theme: clean, bright and modern. There is no sea or sailing theme, and it isn't to come back (2027-01-02). The words people see say so; ids in the
  code are older than that (`gannet` is Skyway Strip, `petrel` the submachine gun, `skiff` a car, `bell` the respawn beacon, `captain` a boss, `squall` the storm).
- Screens (2027-01-02): everything outside the match is `menu.ts` (Play, Locker, Season pass, Quests, Career along the top, `go(tab)`; sheets for modes, friends
  and settings), everything in it is `hud.ts`, and all the styling is `kitefall.css`. One typeface, Archivo, wide and heavy, leaning for names and headlines; one
  yellow button to a page; pale blue for what's picked; tiles on the colour of their rarity (`.r0` to `.r4`). `Game.VIEWS` says where the character stands and what
  colour the room is on each page; the room itself (`makeBooth()`) is 600 m above the island. Pictures of dances and gliders are drawn on the spot (`Game.pic()`).
  The lobby's card pictures are in `public/kitefall/art/`. Anything new in the HUD must also be shown in `Hud.rehearse()`.
- Clean kit: `tools/kitefall/blender/modern.py` models the house fronts (`m_*`), guns and supplies (`w_*`), chests and drops (`l_*`), the airship, control tower,
  hangar, plane, containers and the lobby's stage. `kit.py` packs everything to `kit4.bin` and lists the old parts it leaves out. Give the file a new number when its
  layout changes: players' browsers keep the old one. The painted surfaces come from `tools/kitefall/clean_tex.py` (`clean_c`, `clean_n`).
- The cast: `tools/kitefall/cast.json` says who wears what, `node tools/kitefall/cast.mjs` sculpts all 24 into `public/kitefall/cast3/` (about four minutes;
  `--draft` is quicker and softer, and not for shipping).
- Streets: `hood()`, `strip()` and `cargo()` in `island.ts` lay a place out on a grid (`SPAN`, its size in cells; `GATES`, where roads may reach it). Roads are ruled
  in the ground shader from how near the middle of one a point is (`splat.r`), and their dashes are one mesh (`makeDashes()`).
- A real match: `node tools/kitefall/match.mjs [--from 240] [--secs 50] [--full]` has an autopilot play in the lighter mode, 6x slower, and times every frame. Run it
  by itself. When the computer stalls, so does its fixed sum ("computer 1.1x"), so look at "own work" before blaming the game for a long frame.

- World: `island.ts` makes the whole island from a seed as data (land, twenty realms, roads, buildings as grid pieces, props,
  loot); `world.ts` draws it, `solids.ts` collides and casts rays, `structure.ts` holds every piece up (what loses its
  support comes down). `piecekit.ts`, `propkit.ts`, `arms.ts`, `lootkit.ts` are the models, built in code with `geo.ts`.
- Lands: `LANDS` in `island.ts` says where the snow, desert, marsh, orchard and crater are; `lands(x, z)` gives how much of each
  is anywhere, and the ground, paint, trees and scatter all ask it. Eight places have a method of their own (`NEW`: frost, souk,
  city, fair, court, marsh, keep, star). Their models are in `landmarks.ts` (`SPIN` = what turns), their walls in `farWall()` in
  `piecekit.ts`. A wall skin must not start with b (that means player-built). Snow is ground painted near white.
- Realms: `realms.ts` lays out each great place (`raise()`, one `case` a kind). Its landmarks are modelled in `tools/kitefall/blender/realms.py`, which writes
  what stops a body beside the model (`cb` box, `cc` drum, `cr` ramp) into `realmkit.ts`; they can't be broken, and pieces can be built on them. A part name must
  not be one another prop has already. `isl.lifts` are columns of wind that carry a body up (bots ride them: `wind()` in `bots.ts`), `lava`/`flows` burn and throw,
  `floaty` is where things weigh less, `falls` and `beams` are only looked at; `effects.ts` draws them all. Mushroom caps bounce unless you crouch.
  `node tools/kitefall/realms.mjs` rides every lift, tries every chest, and checks caps, fire and building: run it after touching any of it.
- Pace: `THIN` in `match.ts` is how much of the crowd should be left by the clock; `pace()` scales the damage bots do each other, and how keen they are to
  fight, to keep near it. Bots land spread over the island, with 50 shield. `node tools/kitefall/pace.mjs` plays a match and prints how it thinned out.
- Trade: `trade.ts` has what shops sell (from the seed, the shop and how often it has sold, so every browser agrees), workbench
  prices, what can be eaten and who the captains are. `services()` in `island.ts` stands shops, benches, fires, tonic casks and
  strongboxes about. Captains and guards are actors with `npc` set: they don't count in `left` or `teamsLeft`, and a captain
  drops the key to the strongbox at their `hold`. `Match.bare` is a match without building.
- Look: `look.ts` (one painted material, the sun's shade baked over the island, the air), `nature.ts` (ground, sea, sky,
  grass, leaves), `post.ts`. A 2048 shadow map covers the near 45 m; beyond it the baked shade takes over.
- Chromebooks: the lighter mode (`?lean`) is built to hold 60 fps with the processor slowed 6x. `strain()` in `game.ts` watches how long a
  frame's sums take and sets `thrift` 0-3: far people move and think less often, small far things go sooner. What makes it quick:
  - `swift.ts` draws all scenery (and any single mesh in `paint`: loot, chests, guns, cars) that shares a material in one run of raw WebGL, after
    one invisible triangle has made three ready the material. So `Pool.meshes` is only used on other computers; use `pool.shapes(band)`.
  - `Pool.survey()` looks at each 48 m square once for every pool together; `relay()` lays a third of the pools out in each of the next three
    pictures. Something in a pool that moves must go through `pool.move()`, or it's looked for in the square it was filed under.
  - No long frames: a couple of bodies posed a picture (`glide()` carries the rest along), everybody's body made on the airship, one bot at a time
    making up its mind. Never write to the page each frame what it already says (`hide()` in `hud.ts`): it restyles everything.
  - `node tools/kitefall/slow.mjs [url] [times slower] [folder] [places]` plays in five places at 6x slower, and corrects for whatever else the
    computer is doing; `node tools/kitefall/cost.mjs 5292,5291` compares two dev servers in processor time.
  - Everybody in sight is drawn, out to 440 m (further through a scope): the nearest few have bones, the rest are `crowd.ts`, each skin caught in a
    dozen attitudes and drawn with the scenery. `node tools/kitefall/seen.mjs` stands people in the open and fails if one isn't drawn, and
    checks the shot marker (`struck()` in `hud.ts`: red hurt, blue shield, outline a near miss) from every side.
  - Whatever the browser or the chip has to make ready the first time it's drawn is drawn once behind the loading screen: `Hud.rehearse()` (a copy of
    the whole HUD at 2% opacity, thrown away) and `Swift.rehearse()`. A new HUD part or a new way of packing a shape belongs in there, or it stalls
    the first match. Everything else that can be made early goes through one queue, `spare()` in `game.ts`, one thing in a picture.
  - The camera (`boom()` in `game.ts`) is always in the same room as its owner, and nothing solid is ever cut away or hidden for it (an earlier version
    kept its distance and opened the walls: porches hung in the sky). It plans half a second ahead from how fast you turn and run, slips in
    behind the head at doorways, comes in quickly and goes out slowly. What sticks out from a wall or is thin (`Geo.juts()`) fades right in front of
    the eye; walls never do. `tools/kitefall/camera.mjs` checks it in every kind of room, but look at pictures too: numbers passed the version that looked broken.
  - Shade on the ground: the whole island's is worked out once for the hour (`Shade` in `look.ts`: how high the shade reaches over every metre) and laid on
    the sun in `patchChunks()`. That's all the lighter mode has, with a soft shape under people and cars (`under.ts`); the other mode adds a shadow map near by.
  - In the lighter mode walls, roofs and trees past about 200 m are stand-ins of a few triangles in the colours the real ones come to (`World.faint()`, `stub()`,
    `leafGeo(…, 3)`), except through a scope. Count triangles, not frames: the count is the same on a busy machine.
  - Tiny houses in the middle of nowhere: `huts()` in `island.ts`, plans `1x1`, `1x2`, `2x1`, room letter Z.
  - Every gun with more than one round in it fires for as long as the button's held, reloads, and goes on.
  - Under a house its own floor decides the ground (`applyPads()` in `island.ts`), then its doorstep, then the neighbours.
  - Pictures of the weapons and supplies come packed (`icons.webp`, `icons_lean.webp`): run `node tools/kitefall/icons.mjs` after changing how any
    of them looks. What a match wants made (`listChores()`, everybody's bodies, shapes for the chip) is seen to in the lobby and on the airship.
  - Shaders are readied for the buffer they're drawn into (`Post.ready()`): asked for without it, every one is made twice.
- The island comes ready-made: the build runs `tools/kitefall/bake.mjs` (`isle.ts` packs it) and the game reads that file; without it (dev server,
  or the file failing) the game works the island out itself. Nothing to run by hand.
- The fair's switchback can be ridden (`Ways.rail`, the same curve `realms.py` draws; `a.rail` in `match.ts`). The first visit to each realm pays.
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
  `POIS`, `ROADS`, `LANDS` and `BROOKS` in `island.ts` place its twenty realms (in today's metres; the first is Maple Meadows, where the lobby stands), roads,
  odd countries and streams. Streams: `brooks()` lays each out (always downhill), `carve()` cuts the beds and is run again after anything
  that levels ground, `wet`/`waterAt()` say where water runs, and `makeStreams()` in `nature.ts` draws them. A road crosses on its own
  embankment with a `culvert` prop each side. `doorsteps()` and the door pads in `applyPads()` keep every outside door clear and level.
- Cars: three supercars of our own (Squall, Ember, Meridian), modelled in `tools/kitefall/blender/cars.py` (sections lofted, arches and cockpit cut
  out, lamps and seams laid on the skin by casting rays) and packed with the kit. `cars.ts` draws them and says where the wheels, seats and pipes
  are; `sail()` in `ways.ts` drives them (the code still calls a car a `Skiff`: there were boats once). `node tools/kitefall/cars.mjs` drives one.
- Indoors: `tools/kitefall/blender/home.py` makes the furniture, wall linings and floors (and writes `homekit.ts`, their sizes). `ROOMS` in `plans.ts`
  says what each kind of room holds and how it's lined; `homes()` in `island.ts` puts it in, middle first, then along the walls, and takes things
  out again until the whole floor can be walked (`passes()`). What's only looked at (linings, floors, curtains, pictures, lamps) is in `isl.trims`,
  not `props`: no id, no collision, gone with the wall or floor it's on. Run `node tools/kitefall/houses.mjs` after touching any of it.
- Chests: `spread()` thins heaps (no more than a handful within 26 m), gives nearly every house at least one, and fills open country so that no dry
  land is much over 60 m from one.
- `node tools/kitefall/net.mjs` waits longer with `SLOW=2`, for a busy machine. A public file whose layout changes gets a new name (players' caches):
  the kit is `kit3.bin`, gzipped, unpacked in the browser.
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
- Houses are dressed from a kit modelled in Blender: `blender -b -P tools/kitefall/blender/kit.py` writes `public/kitefall/kit3.bin`
  (window frames, shutters, bays, balconies, porches, shopfronts, timbering, laid roofs, corners, dormers, chimneys, sea stacks; each part
  has a near and a far shape and its corner shade baked in). `kit.ts` unpacks it, `facade()` in `piecekit.ts` says which parts a wall
  wears, and `dressUp()` in `island.ts` gives each house its scheme (`PieceSpec.alt`) and hangs corners, drains, signs and dormers on it.
  It is looks only: holes, floors and dice are untouched. Every distinct `alt` is a draw call close to; far off they share one shape
  (`Pool.twin`), and the near shape throws the far one's shadow (`World.shaded`).
- Surfaces are made in Blender too: `blender -b -P tools/kitefall/blender/textures.py -- <dir>` then `python3 tools/kitefall/paint_tex.py <dir>`
  packs them (`surf_c`/`surf_n`, 1024 a layer, and `_s` at 512 for lean mode). No scans.
- Characters are painted: `cast.mjs` sculpts each, thins it to about 11,000 triangles, has Blender lay it flat (`blender/unwrap.py`) and works out every
  dot of a 1024 px picture and its relief from the sculpt itself, so trims, seams and stitches stay crisp (`det` is a part's fine relief, `stitch`
  sews its colour edges, `uv` paints it finer). `cast.ts` draws near bodies with those, recolours outfits in the shader, and draws far ones (34 m on)
  with a colour at each point. `--draft` bakes at half size; all 24 take about 4 minutes, four at once. A part must fit inside the box it's given.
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
- Camera: always the same distance back (3.2 m, 1.9 aiming), indoors and out: houses don't move it. `open()` in `game.ts` finds what stands
  between it and the player and has that not drawn (planes in `U.uCut*`, a material `open` worn only meanwhile; the storey above keeps its
  walls). `node tools/kitefall/camera.mjs [url] [rooms]` spins and runs through rooms and doors and fails if the distance changes, anything
  is drawn in between, the view jumps or the barrel passes a wall (`Match.muzzleOf`); it also checks the scope, the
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
  skeleton (MIT) into `public/kitefall/cast2/` (~1 min for all eight; pass names for some). `avatar.ts` plays the mocap and
  poses spine and arms over it. The mixer leaves unmoving bones unwritten, so last frame's posing is undone first.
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

## Discesa (`discesa.html`, `src/discesa`)

A first-person downhill mountain bike race through the real streets of Venice, about 1 km, against the clock. The page can only be opened from the games page, like the others.

- **The map is real.** `tools/venice/osm.py` reads an OpenStreetMap extract (`assets-src/venice/osm/venice.json`, not in git; the Overpass query is the bounding box 45.4320,12.3255,45.4400,12.3420). `route.py` finds the riding line through the alleys, `course.py` lays the decks, gaps, steps, berms and fences on it and writes `public/venice/course.json`. The physics and the Blender build both read that file, so what you see is what you ride. Credit for OpenStreetMap must stay (`public/discesa-credits.html`).
- **Everything is built in Blender.** `tools/venice/all.sh 64` runs `blender/venice/build.py` (the city: `city.py`, `facade.py`, `dress.py` for the race and the washing, `sights.py` for the Rialto, San Marco and the boats; then Cycles bakes the light) and packs it (`pack.py`, `pack.mjs`). Add `--tex` after changing surfaces. About 8 minutes at 64 samples, 2 at 16. Then run `node tools/venice/see.mjs` (needs the dev server on 5231): it works out which pieces can be seen from where, and **must be rerun after every city build**.
- `blender/venice/bike.py` = bike and gloved hands, `people.py` = the crowd, `shops.py` = the shop windows (then `atlas.py`), `tex.py` and `sky.py` = surfaces and sky. Libraries for Blender's Python go in `assets-src/venice/blpy`.
- **Greenery**: `blender/venice/plants.py` models eight sprays leaf by leaf (ivy, hanging strands, bush, Virginia creeper, wisteria, geranium, bougainvillea, weeds) and photographs them with their cut-out into `surf/plantsA|B`; `tools/venice/green.py` (last step of `city.py`) plants them: creepers round the windows, canopies over the alleys, pots, trees, roof terraces, and the far towers and domes. They sway in the vertex shader and let half the light through in the bake. After new sprays bake with `--tex`. A bake under 48 samples leaves speckled shade under leaves.
- **Riding** (`sim.ts`, `track.ts`): 480 steps a second, runs in plain Node. The bike is built up of its weights: a frame, two wheels on their own suspension (raked fork and shock with rising air springs, slow and fast damping, tyres that squash) and a 74 kg rider on arms and legs who works in the bike's own axes, balances fore and aft, crouches and springs, and in the air can turn the bike only as far as their own body turns against it. Tyres share one budget of grip between holding, driving and stopping; sand, rock, dirt and boards each hold differently. Leaning is an upside-down pendulum steered by the bars. Traps: the ground's push must go through unclipped on slopes, and straight into the frame when a wheel is at the end of its travel, or hard landings throw the bike forward. After changing the bike or a course run `tools/venice/ride.mjs .7`, `1` and the same with `--desert` (clean or nearly), `--keys --desert late=.15` (a person on a keyboard; three or four crashes is normal there), `feel.mjs`, and `tools/desert/jumps.mjs`, which takes every jump at 85 to 115 % of the planned speed (all must hold up to 107 %). `ride.mjs --why` prints the last moments before each crash. `ride.mjs jit=7` stutters like a busy computer, and `starts.mjs venice 1010 25` rides whole races inside the game itself, countdown and stutter included: run it for both places, it finds what `ride.mjs` cannot (Venice 0 crashes in 25; the desert `desert 2120 16`).
- **The rider's view** (`camera()` in `main.ts`, `ride.ts`, `rider.py`): the camera hangs 33 cm behind and 20 cm above the bars, on the bike and not on the head (it leans 85 % with the bike while the horizon tips 40 %), so the bars fill the bottom of the picture; the body's rise and fall moves it against them. eyes look at the street ahead, the neck keeps the horizon nearly level, and shake comes from what the suspension does (`sway.mjs` prints how much). Arms are bumstrum's with their own textures; trousers were hung by Blender's cloth solver (cached in `build/leg_cloth.npy`). The jersey sleeve is hung the same way (`sleeve_cloth.npy`; delete either file to hang it again) and printed by `rider.py`, which also makes the full-finger gloves out of the arm model's own stitching and draws the lettering on the bike. Always run `rider.py` after `bike.py`. On High the paint and metal mirror the street through a small live cube (`Ride.mirror`, one side a frame), and the computer on the bars shows real speed and time (`Ride.screen`).
- **Looks** (`city.ts` is one shader for the whole city, `ride.ts` the bike, `post.ts` the camera). Low is chosen when the page loads (`?q=low|high`, Chromebooks get Low): half-size pictures, no small details, no blur, shadows or water mirror); blur follows the light like a real camera's shutter, short in the sun and long in the alleys.
- **Two places** (`place.ts`, `?map=desert`, chosen in the menu; each keeps its own times). **Red Ledge**, the desert, is made the same way in `tools/desert`. `course.py` draws the trail and works out every jump from the speed a rider brings to it (lip, arc, a landing that slopes the way they come down) into `course.json` and `strip.binz`, the ground 6 m to each side that both the physics and Blender use. Rule: **no flat ground**; it prints how much of the trail is within 3 degrees of level (1 %). Base slope 8 to 9 degrees, which is where rolling and air drag settle at about 65 km/h; swells of 15 cm every 16 m stay just under what throws the bike; landings steeper than 39 degrees pitch the rider over; run-outs need a radius of 36 m or more. `sl`, `sr` are how the ground leaves the trail, `ml`, `mr` the mountain beyond (up or down a metre), and `land.py` builds the flanks from them (`mountain()`: every stretch of trail has its say, near ones loudest, or there are knife-cut seams), with a wall above the ledge and a drop below it; `built.py` the take-offs, flags and people. `fetch.py`, `tex.py`, `blender/desert/props.py` and then `blender/desert/sage.py` (sagebrush and rabbitbrush, modelled leaf by leaf) make surfaces, stones and plants (sources in `assets-src/desert`, not in git). Build with `PLACE=desert tools/venice/all.sh 64` (`--tex` after new surfaces or plants), then `PLACE=desert node tools/venice/see.mjs` (about 4 minutes). The other tools take `PLACE=desert` too, `shot.mjs` takes `map=desert` in its address. `dust.ts` is the dust. On this map the tyres roll heavier, the bike can be steered a little in the air, and steering help eases it back from the edge of the trail and lines it up with landings (`T.c.strip` in `sim.ts`).
- `gpu.mjs` measures what a frame costs without the screen's 60 a second hiding it. `play.mjs keys|run|pace` plays it in a real browser; `shot.mjs out.jpg "q=high" '["D.at(100,9)"]'` takes pictures.

## Yield Point (`yieldpoint.html`, `src/yield/`)

A soft-body car sandbox in the manner of BeamNG.drive, with our own name, cars and map. Every car is about 330 mass points joined by 2,200 beams, stepped 2,000 times a second in a worker: beams stretch, fold for good past their yield point and tear; doors, bonnet, bumpers, arms and engine hang on joints that let go.

- `sim/`: `build.ts` holds every strength (`CLASS`), `world.ts` beams, contact, posts, tyres, `car.ts` springs, engine, gearbox, heat, leaks, fire, `host.ts` machines, train, drivers, crash tests, the frame that goes to the picture. `kernel.ts` is the beam loop in WebAssembly, made from `tools/yield/beams.wat` by `wat.mjs` (one memory a body; `World.beams` is the same thing in plain script, used where there is no SIMD: change both).
- `place.ts` makes the valley (heights, roads, everything solid) for the physics and the picture alike. `scene.ts` draws it, `model.ts` + `carview.ts` bend one skin over the nodes on the graphics card, `fx.ts`, `audio.ts` (all sound is made in code), `ui.ts`, `main.ts` (cameras, replay, keys).
- The dummy: `sim/dummy.ts` (19 nodes, belt, airbag, dashboard; without a belt it leaves through the windscreen once it is 27 km/h faster than its car), drawn by `dummyview.ts` from `tools/yield/blender/dummy.py`. Challenges: `trials.ts` (rules, medals), set up by `Host.trial`; `bill.ts` is the repair bill.
- Cars: `tools/yield/blender/cars.py` is one table of numbers a car; `body.py` cuts the panels out of smooth surfaces, `nodes.py` takes the physics nodes from the same surfaces. `tools/yield/look.sh coupe f,r,b [hide=hood]` for pictures, `tools/yield/car.sh coupe` and `car.sh coupe lo` to build (detailed and light), then `python3 tools/yield/pack.py coupe coupe_lo`. Restart the dev server after new files in `public/`.
- Checks: `lab.mjs <car>` (crash lab, no pictures, 4 s), `spots.mjs` (every place and set-piece), `trials.mjs` (a simple driver in every challenge, to set medals by), `play.mjs` (real keys and pointer), `live.mjs` (the live site), `slow.mjs` (slow processor), `shot.mjs` (pictures), `tune.sh 'rail=3e3' 'rail=5e3'` (strengths side by side). Dev server: `node_modules/.bin/vite -c tools/yield/dev.config.mjs`, port 5299.
- Stiffness and damping of every beam are capped by what its nodes can take in one step (`build.ts`); a part that blows up means something got past that cap.

## Trailbrake (`trailbrake.html`, `src/trailbrake/`)

A racing simulator at Lime Rock Park, written from scratch on 2026-12-23 in Three.js. `car.ts` is the physics (400 steps a second: brush tyres, unsprung corners, clutch,
gearbox, limited-slip differentials), `specs.ts` the cars' figures, `track.ts` the surface the wheels feel, `ai.ts` the rivals (same physics), `input.ts` the key steering.
`gfx.ts`, `world.ts`, `props.ts`, `carview.ts` draw it.

The circuit is measured, not modelled: `tools/trailbrake/geo.py` fetches the surveys, `unroll.py` finds the painted edges in the photograph, `trace.py` holds the hand-traced
rails and kerbs, `track.py` and `world.py` write `public/trailbrake/track`. `blender/grow.py` the trees, `blender/props.py` the paddock,
`sky.py` the skies and surfaces. Sources live in `assets-src/` (not in git). Checks, all in node: `physics.mjs` (against the real cars' figures), `laps.mjs`, `race.mjs` (eight
rivals), `keys.mjs` (a player with only arrow keys), `calib.mjs` (how hard each rival may push). `?bot=1` lets the computer drive, `?tier=0..3` sets the graphics.

The eight cars are our own Blender models, no downloaded ones (`tools/trailbrake/blender/`). `carkit.py` turns eleven lines a car, sill to roof, into one smooth skin and
cuts glass, lamps, grilles and shut lines into it along drawn curves; `parts.py` and `trim.py` are the shared pieces (tyres, wheels, brakes, seats, dials, lamps); `cars/<id>.py`
is one car. Drawings to measure from are in `assets-src/trailbrake/refs` (never shipped). To change a car: `blender -b -P tools/trailbrake/blender/car.py -- rs 0,1 16 900x506`
(pictures in `/tmp/r_rs_*.jpg`), then `assets-src/trailbrake/venv/bin/python tools/trailbrake/pack.py rs`, then `node tools/trailbrake/looks.mjs rs` for the game's own pictures.
`rig.ts` is what moves inside a car: the driver (`blender/driver.py`, `pack.py driver`; arms reach for the wheel, the right hand for the lever), needles, screens, and the mirrors,
which share one picture taken backwards from the car. Dials, screens, mirrors and levers are placed by the car's own Blender file (`P.gauge(role=)`, `P.display`, `T.cabmirror`, `P.LEVER`).
The tyres have three heat strips and a pressure, the discs heat and fade (`PAD` in `car.ts`), dirt and flat spots stay on the tyre, downforce follows the ride height.
`blender/cabin.py` is the cabins' trim (seams, vents, knobs, door cards, wheels), laid on the dash and doors by throwing rays at them; `pack.py` bakes soft contact shadows into the points.
Steering help (`HELP` in `input.ts`, on for keys and touch, off in Settings) only turns the wheel. `keys.mjs` measures it (`HELP=0` without), `pad.mjs` checks the gamepad and its rumble with a pretend one.
From the driver's seat: `head.ts` is the head on its neck (`head.mjs` keeps it from making anyone ill), `Gfx.cabin` a second, fine sun shadow for your own car's inside, `CarView.shield` the glass
with its reflection of the dash and its dust. The picture also has contact shadows (`mAO`) and an eye that gets used to the light (`mEye`). Shaders that ask for `cab: true` need that shadow to exist from the start.
Cabin materials: `cloths.py` packs scanned leather, suede, cloth, carpet and plastic into `tex/cloth.webp`; `Gfx.fabric` lays them on, chosen by each point's roughness (see `MATS`). `Gfx.cabLight` lights closed cabins through their windows (`uPort`).
Sleeves in `driver.py` are simulated cloth, kept in `assets-src/trailbrake/build/cloth_*.npz`; run the limbs side by side with `SIM=fa|ua|thigh|shin`. Parked cars, transporters, trailers and canopies: `vehicles.py` (build each name side by side, `-- sedan`), then `vehicles_pack.py`; magenta and cyan in the file are swapped for each one's own colours in `props.ts`. Each road car is built twice, detailed and plain, because shut lines stop the simplifier.
Spectators carry a second pose and a head weight; `props.ts` moves them and turns their heads after the nearest car (`watch`). Spectators are `folk.py`, made from `~/Humans/out/human.glb`, near and far versions swapped in `props.ts`.
`feel.mjs` measures lean, dive, ride and turn-in against typical real figures: check it after changing springs. `hitch.mjs` finds real stutters even when the Mac is busy (best of several runs, frame by frame). `cost.mjs` compares what a frame costs in two builds, turn about (this Mac is often busy, so fps alone misleads).
Credits in `public/trailbrake-credits.html` must stay.

## Biscayne (`biscayne.html`, `src/biscayne`)
A supercar in the real Miami, at true scale: South Beach, the causeways and islands, Downtown, Brickell, Wynwood, Little Havana. Three.js r186 with WebGPU and TSL only (no WebGL version: `play/gate.ts` says so
politely, and guesses the quality from the graphics chip until the player picks one). Start with `docs/biscayne/DESIGN.md`; each part has its own page beside it (ENGINE, GEO, GROUND, BUILDINGS, PROPS, PEOPLE, PLAY).

The map is made from OpenStreetMap, NAIP photographs and the USGS elevation model by `tools/biscayne/geo` and `ground`; buildings, crowds and traffic grow from those tables in the browser (`build/`, `life/`). Models: Blender
(`tools/biscayne/blender`), people `tools/biscayne/people`. Big sources live in `assets-src/biscayne` (not in git). Dev server: `npx vite -c tools/biscayne/dev.config.mjs` (port 5391).
Look with `node tools/biscayne/view.mjs "drive=1&auto=1&hour=17.6&place=ocean_drive_10" out.jpg '[["1",6000]]'`; check with `drive_test.mjs`, `play_test.mjs`, `title_test.mjs`, `perf.mjs`; wrap anything heavy in `tools/biscayne/heavy.sh gpu|blender|cpu`.
The build packs the small files (`tools/biscayne/packs.mjs`). Credits in `public/biscayne-credits.html` and `docs/biscayne/credits` must stay: the map is ODbL, the cars are CC BY, the people MIT.

## Windrow

`windrow.html`. A realistic ride-on mower, four overgrown lawns and a lake. The source is its own project (`~/Windrow`, reidwcoleman/windrow, README there); `src/windrow`, `public/windrow`, `windrow.html` and `public/windrow-credits.html` are copied here by its `tools/publish.mjs <this folder>`: change it there, not here. The credits page has to stay (CC BY).

## Passo Nero (`passo.html`, `src/passo`)

A realistic driving game in nine places (`places.ts`, the Places menu, `?at=<id>`): six real circuits (Spa, Monza, Zandvoort, Silverstone,
Red Bull Ring, Bahrain), the wet mountain of Passo Nero (five events and free roam), Capo Serena on the coast and Red Mesa in the desert.
Seven rivals drive real cars under the same physics. Six views (C). `tracks.mjs` turns surveyed centrelines into `src/passo/tracks.json`;
Suzuka is left out because the land here cannot pass over itself.

The driver's seat: `cockpit.ts` (cabin, dials, screen, windscreen display, night lights: `GLOWS`, L changes them) and `arms.ts` (two-bone arms, nineteen joints,
hand-over-hand steering, a right hand that goes to the lever before each change). `blender/cockpit.py` builds the cabin, `icons.py` its symbols and the arms' pictures,
`blender/arms.py` the arms and their holds: fingers are closed until the skin touches the rim or the knob, so rerun it if either changes size (source model: `arms` in
`cars.sources.json`, saved as `assets-src/passo/hands/e3c42c05.glb`). `film.mjs out.jpg shift|turn|wake` shows any movement picture by picture.
Each wheel has its own weight between the suspension and the give of its tyre, so rough road moves the wheel and not the grip; the hands (`Hands`, and
the steering block in `CarSim.step`) only turn the wheel to the angle a bend settles at and wind it back when the tail comes round. `physics.mjs feel`
measures what a driver notices by arrow keys (hunting, lift-off, power, flicks, mashed keys). The frame takes whole steps that end at the picture: never
go back to a fixed step with a leftover, it judders.
Handling (Settings): **Drift**, the default (`drifter()` in `sim.ts`: grips until the handbrake, wheel and foot held together, a kick of the
throttle or a flick from side to side lets it go, then holds its angle. Nothing but the tyres holds it: `CarSim.balance` turns the front wheels to the force that keeps the nose where it is
wanted, the foot keeps the rear tyres spinning, and the engine has a real clutch that opens with the handbrake. Never add a turning force to the body; `physics.mjs drift`), or **Real car**, below. Rivals always drive the real one. Hitboxes (`hits.ts`) are outlines cut from each model at the height of a car, worked out
beforehand: after changing a model run `node tools/passo/hits.mjs bake`, then `hits.mjs` to compare them with the models. Damage (`damage.ts`) crushes the car's own mesh
where it was hit, takes off bumpers and mirrors, cracks the windscreen. `hurt.ts` is what it does to the driving (bent wheels pull and
grip less, a hard blow on a wheel lets the tyre down, a pushed-in nose loses water until the engine overheats, the engine's end costs power); `physics.mjs hurt` checks that it can always
still be driven. Settings > Crash damage turns that part off; R mends everything.
Light: tyre smoke, steam and dust are volumes worked out by `smoke.py` and lit in `fx.ts`; the crowd (`blender/crowd.py`, Microsoft Rocketbox, MIT) are cards the props shader moves (kind 12);
`pipeline.ts` also draws a close shadow map for the cars alone, what the paint mirrors (`reflect`, a side a frame), and light in the air (AIR: sun shafts, headlamps in mist). Low leaves the last three out.
Measure a whole frame (`__pn.film`), not `stage.frame`: the mirroring happens outside it.

The car (`sim.ts`) is tuned to published road tests, not to taste: `node tools/passo/physics.mjs real` compares 0-60, 0-100, stopping and
skidpad with the 911 Turbo S and DB11; `pad` is the test pad, `road <car> <place|all>` drives laps, `grid.mjs <place|all>` runs whole races.
Tyres heat up and go off, brakes fade, loaded tyres give less, rain takes about a fifth of the grip. The hands hold an angle of the wheel, not a
slip angle: holding the slip takes the steadiness out of the car and it swings.
Keys go through `Hands` (`sim.ts`): arms and feet take time, so a tap is a nudge and full cornering builds over half a second. `keys <car>
<place|all>` measures that and sends someone with on/off keys and late eyes round each place; run it after any change to the steering.

Art, all written to `public/passo`. Cars: openly licensed models (`tools/passo/cars.sources.json`, credited in
`public/passo-credits.html`; keep both) through `blender/real.py -- corvara` (sorting, debadging, three levels, shade; `_hi.binz` is the
finest and only loads for cars seen close). The cabin: `blender/cockpit.py`. Scans (Poly Haven, ambientCG, CC0) come down with
`fetch.py` into `assets-src/passo` (not in git): `scans.py` makes the ground and bark, `leaves.py` the leaf atlas, `sky.py` the clouds.
Built in Blender: `blender/forest.py trees` (the trees), `props.py` (rails, signs, chalets), `extras.py` (plates).

In the browser: `world.ts` is the map (roads, heights, woods, rails) and answers every "how high, which road" question; `pipeline.ts`
draws a frame (solids, then the wet road reading them for its reflections, spray, TAA with per-car motion, shutter blur, bloom, film);
`lit.ts` is the light every material shares; `sim.ts` the player's car, `rivals.ts` everyone else, `path.ts` the routes.

`cockpit.ts` is the driver's seat (dials, map, hands, mirrors); the windscreen's rain and wipers are the GLASS pass in `pipeline.ts`.

The car (`sim.ts`) is one rigid body on four springs and dampers; each wheel spins on its own and shares one grip budget between turning and pulling.
Lean, dive, wheelspin, lock-up, slides, jumps and rolls come out of that: tune `SPECS`, not effects. The steering asks for tyre slip, not an angle, so
full lock never just scrubs. `assist` is 1 (full), .5 (lets it slide) or 0. Run `physics.mjs` after any change to it or to the road's shape in `world.ts`.

**Low is a way of drawing of its own** (`lean.ts`; Chromebooks, machines with four cores or fewer, and any that had to be let down to Low before). Everything is drawn once, straight
onto the screen: no picture in high range, no history, bloom, shadow map or reflection pass. Each surface has a short shader (`leanfs.ts`, given to `mat()` as `lvs`/`lfs`; a surface without
one uses its full shader with the lens put on the end), light and haze are worked out at the corners, noise comes from a 64-dot picture, cars stand on soft cards (`shade.ts`), far land is
one coarse sheet, and small pictures come from `public/passo/lite` (**run `python3 tools/passo/lite.py` after changing a ground, bark, leaf, smoke or sky picture**). The choice is made as
the page loads, so changing to or from Low in Settings loads it again. `ladder()` in main.ts looks at who is late: the graphics (fewer dots) or the processor (woods and trackside end sooner).
`?lean=1`/`?lean=0` forces it, `?chromebook=1` plays as a Chromebook. `node tools/passo/cb.mjs gpu|cpu|load spa,passo` measures it, `slow.mjs passo 20` runs a race on a processor six times slower.
A new surface needs a look on Low too. Aim: about 2 ms of graphics a frame on an M1.

Checks: `node tools/passo/view.mjs "q=high&auto=1&view=1" out.jpg '[["js", ms]]'` (pictures), `node tools/passo/live.mjs` (the live site), `node tools/passo/physics.mjs [pad|road] [car]` (the car alone, in
plain Node: 0-60, stopping, cornering, slides, jumps, then every route), `node tools/passo/drive.mjs race 0,1` (races in the real game, to the flag), `node tools/passo/perf.mjs`. URL: `?go=roam&s=1500`, `?go=salita`, `?look=notte`, `?q=low`, `?auto=1`.
