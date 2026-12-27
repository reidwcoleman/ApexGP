# Buildings: where things come from

| what | author | licence | link | changes |
|---|---|---|---|---|
| Footprints, heights, names of landmarks | OpenStreetMap contributors (and the sources listed by geo) | ODbL | openstreetmap.org | made into three-dimensional buildings by `src/biscayne/build` |
| Surface scans `a0..a14.webp`, `n0..n14.webp`: Stucco, Painted Plaster Wall, Concrete Wall 008, Rectangular Facade Tiles, Painted Brick, Clay Roof Tiles 02, Painted Metal Shutter, Terrazzo Tiles, Concrete Floor 01, Plastered Wall 02, Wood Shutter, Coral Stone Wall, Beige Wall 001, Box Profile Metal Sheet, Concrete Pavement | Poly Haven (polyhaven.com) and its photographers | CC0 | polyhaven.com/textures | colour divided by its mean (painted by the building), blotches flattened, resized (`tools/biscayne/facade/textures.py`) |
| `a15`, `n15` (louvres) | made here | own work | | numpy |
| `rooms.webp`: 16 furnished rooms | made here in Blender | own work | | `tools/biscayne/facade/rooms.py` |
| `m0..m11.webp`: ten wall paintings (flamingos, macaw, quarter circles, hibiscus, wave and fish, stripes, heron, loose shapes, palms, ray), ivy, pasted posters | made here | own work | | drawn by code: `tools/biscayne/facade/murals.mjs`; no real artist's work was used |
| Letters in `signs.webp`: Limelight, Federo, Righteous, Josefin Sans, Bebas Neue, Poiret One, Fascinate, Pacifico, Lobster, Bungee, Playfair Display, Alfa Slab One, Kaushan Script, Montserrat, Anton, Oswald, Staatliches, Tilt Neon, Sacramento, Monoton | their authors, through Google Fonts | SIL Open Font License | github.com/google/fonts | drawn into one picture (`tools/biscayne/facade/signs.py`); posters, menus and all names are invented here |

Photographs from Wikimedia Commons were only looked at for reference; none is in the game.
* `facade/m10.webp` (leaves on walls and shrubs): drawn by our own `tools/biscayne/facade/ivy.py`, no source pictures.
* `facade/a16..a18.webp`, `n16..n18.webp` (thrown plaster, glass blocks, cast reliefs) and `facade/low.webp` (stains, cracks, graffiti, notices, machines): own work, drawn by `tools/biscayne/facade/low_textures.py` and `low_decals.py`; all words and names on them are invented. Letters: the fonts listed above.
* Looked at for low houses (nothing taken from them): photographs of the Miami Beach Architectural District by the Historic American Buildings Survey (Library of Congress), and of Ocean Drive, Little Havana and Wynwood on Wikimedia Commons.
* Towers, tops, halls, screens, arena, crane, bridge lights (`src/biscayne/build/tower_*.ts`): own code, no new files, no new sources. Sixteen photographs of Miami from Wikimedia Commons were looked at only.
