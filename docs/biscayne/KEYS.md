# Key Largo in the world (all of it is built and in `public/biscayne/geo`)
Same metres, same axes as the city (x east, z SOUTH, y up, yaw 0 looks south). Real Key Largo is moved by a fixed shift:
`X = (lon + 80.475) * cos(25.1 deg) * 111319.5`, `Y = (25.135 - lat) * 110763`, **game x = X - 5950, z = Y + 1050**. World bounds: x as before (-4811.64 .. 4510.91), z -2769.05 .. **7424**.

## The house's lot (fixed)
Bay side, at the end of a small sandy lane off the highway ("Sandspur Lane", our own name: it has none in life). The water lies to the NORTH-WEST; sunset over the water, the Brickell skyline 3.8 km due north over the bay, the long bridge on the way there.
| corner | x | z |
|---|---|---|
| P1 shore, south-west | -2951.6 | 5760.7 |
| P2 shore, north-east | -2935.4 | 5749.1 |
| P3 lane, north-east | -2917.3 | 5774.2 |
| P4 lane, south-west | -2933.5 | 5785.9 |
* 20 m along the water, 31 m deep. Middle of the shore side M = (-2943.5, 5754.9). Axes: along the shore to the north-east `u = (.8115, -.5843)`, inland `w = (.5843, .8115)`.
* A house that faces the water has **yaw -2.518**, one that faces the lane **yaw .624**.
* Ground: waterline (y about 0) at the shore side, a sandy bank up to **y 1.30** 8 m inland; flat at 1.30 from there to the lane. Middle of the building ground: M + 18 w = **(-2933.0, 5769.5)**.
* **Drive**: the lane ends at **(-2920.0, 5778.0)** (5.6 m north-east of the lot's middle line, at its back edge), y 1.30, coming from the south-east; a truck that stands in the drive with its nose to the water has yaw -2.518, with its nose to the lane yaw .62. The lane meets the southbound side of US-1 at (-2848.6, 5876.1).
* **Dock** (HOUSE builds it, MAP leaves the place free: no mapped dock on the lot): root at the shore **(-2947, 5757)**, straight out along `-w` = (-.5843, -.8115), 20 to 25 m long; water 1 to 1.5 m deep at its end. Register its planks with `ctx.ground.add` so that people can walk on it.
* MAP keeps the lot itself bare (ground kind 5 sand / 4 grass, no trees, no props, no parked cars). Neighbours: a small house north-east of the lane, trees to the south-west.

## Places
| what | about x, z |
|---|---|
| marina basin with docks, dry-stack sheds, boat ramp | -2575..-2465, 6287..6440 (street: Ocean Bay Drive) |
| bay-side fishing pier and restaurant | -2650..-2585, 5010..5160 |
| shops along US-1 (one row on each side, a shopping centre with a car park) | from (-2970, 6030) to (-2440, 5590); centre (-2380, 5560) |
| community park with ball fields | -2365..-2130, 5580..5865 |
| canal streets with sea walls and private docks | -2470..-1590, 5290..5990 and -2700..-2000, 6540..6740 |
| US-1 (Overseas Highway) | (-3530, 6500) in the south-west .. (-1900, 4900) in the north-east |
| the closed end of US-1 (bridge works, turning place) | turning place from (-3472, 6492) round to (-3422.5, 6542); the closed bridge goes on to the south-west from (-3472, 6492), direction (-.710, .704): concrete across the road 47 m on, three spans out over the water |
| the long bridge | 2,109 m: leaves the key at (-1762, 4820), straight 45 deg west of north to about (-2476, 3665), highest (15 m of clear water under it) at (-2128, 4010), bends west, joins the Rickenbacker Causeway on Hobie Island at (-2998, 3387) |

## Map files: what is new (contract)
* `buildings.binz` gets three more types after `garden_wall`: **18 `stilt_house`** (one storey raised on posts: `base` = ground, `height` to the eaves, floors 2 = open ground level + living floor), **19 `trailer`** (single-wide, 4 x 14 m), **20 `marina_shed`** (dry-stack storage, metal). A reader that does not know them draws them as `house` / `kiosk` / `warehouse`. All houses of the Keys have zone `key_largo`.
* `things.binz` gets the sort **`mangrove`** (red mangrove at the water's edge and in the wetlands, scale 1 = 5 m high). Everything else uses the sorts that exist.
* New zones after `port`: `key_largo` "Key Largo", `overseas` "Overseas Highway".
* Streets of the Keys: no kerbs (edge of the asphalt 3 cm over the ground), sandy shoulders are ground `kind` 9 (pale crushed coral there), natural shores slope into the water without a coping.

## Where signs over the road belong (DRESS)
A lane's own point: `x, y, z`, yaw = the way it is driven. Two lanes of 3.5 m each way; the second lane lies to the right of the first one named here unless it says otherwise. The post stands right of the outer lane plus 3 m; on the bridge on the parapet.
| for whom | x, y, z | yaw |
|---|---|---|
| to the city, past the shops | -2317.9, 2.9, 5386.7 | 2.35 |
| to the city, last sign on the key (Miami, Miami Beach) | -1905.4, 2.4, 4973.8 | 2.37 |
| to the city, coming down from the bridge | -2684.3, 8.9, 3476.9 | -2.12 |
| to the Keys, before the bridge (Key Largo) | -2958.6, 5.1, 3397.7 | 1.51 |
| to the Keys, first sign on the key | -1802.1, 2.2, 4848.5 | -.79 |
| to the Keys, before Sandspur Lane | -2705.4, 3.1, 5738.0 | -.81 |
| to the Keys, the road ends (bridge closed, all turn) | -3300.3, 3.0, 6321.1 | -.79 |

## Starting places in `map.json`
`sandspur` (at the house's lane, nose to the highway), `key_marina`, `key_shops`, `key_canals`, `key_park`, `key_end`, `bridge_north` (on the bridge, to the city, the skyline ahead), `bridge_south` (on the bridge, to the Keys).
