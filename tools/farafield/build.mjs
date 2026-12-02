// Far Afield: candidates.json (curate.mjs) minus the rejects (reject.json, from looking at the
// review.py sheets) -> public/farafield/locations.json, with regions and readable country names.
//   node tools/farafield/build.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { feature } from 'topojson-client';

const dir = new URL('./', import.meta.url);
const cands = JSON.parse(fs.readFileSync(new URL('candidates.json', dir), 'utf8'));
const URBAN_MIN = 0.6;
const urban = fs.existsSync(new URL('urban.json', dir)) ? JSON.parse(fs.readFileSync(new URL('urban.json', dir), 'utf8')) : {};
// hand calls on the borderline ones, from looking at them: streets CLIP scored low, parks it scored high
const over = fs.existsSync(new URL('urban_override.json', dir)) ? JSON.parse(fs.readFileSync(new URL('urban_override.json', dir), 'utf8')) : { keep: [], drop: [] };
const isUrban = (id) => !over.drop.includes(id) && (over.keep.includes(id) || (urban[id]?.urban ?? 1) >= URBAN_MIN);
const reject = new Set(fs.existsSync(new URL('reject.json', dir)) ? JSON.parse(fs.readFileSync(new URL('reject.json', dir), 'utf8')) : []);

const NAMES = {
  'United States of America': 'United States', 'Bosnia and Herz.': 'Bosnia and Herzegovina', 'Dem. Rep. Congo': 'DR Congo', 'Dominican Rep.': 'Dominican Republic',
  'Central African Rep.': 'Central African Republic', 'Eq. Guinea': 'Equatorial Guinea', 'S. Sudan': 'South Sudan', 'Macedonia': 'North Macedonia', 'Czechia': 'Czech Republic',
  'Antigua and Barb.': 'Antigua and Barbuda', 'Solomon Is.': 'Solomon Islands', 'Faeroe Is.': 'Faroe Islands', 'Fr. Polynesia': 'French Polynesia', 'N. Cyprus': 'Cyprus',
  'St. Vin. and Gren.': 'St Vincent and the Grenadines', 'St. Kitts and Nevis': 'St Kitts and Nevis', 'Falkland Is.': 'Falkland Islands', 'Cayman Is.': 'Cayman Islands',
  'British Virgin Is.': 'British Virgin Islands', 'U.S. Virgin Is.': 'US Virgin Islands', 'Turks and Caicos Is.': 'Turks and Caicos', 'N. Mariana Is.': 'Northern Mariana Islands',
  'W. Sahara': 'Western Sahara', 'Somaliland': 'Somalia', 'eSwatini': 'Eswatini', 'Åland': 'Finland', 'Marshall Is.': 'Marshall Islands', 'Cook Is.': 'Cook Islands',
  'São Tomé and Principe': 'São Tomé and Príncipe', 'Wallis and Futuna Is.': 'Wallis and Futuna', 'Pitcairn Is.': 'Pitcairn Islands',
};
const AFRICA = /^(Algeria|Angola|Benin|Botswana|Burkina Faso|Burundi|Cabo Verde|Cameroon|Central African Rep\.|Chad|Comoros|Congo|Côte d'Ivoire|Dem\. Rep\. Congo|Djibouti|Egypt|Eq\. Guinea|Eritrea|eSwatini|Ethiopia|Gabon|Gambia|Ghana|Guinea|Guinea-Bissau|Kenya|Lesotho|Liberia|Libya|Madagascar|Malawi|Mali|Mauritania|Mauritius|Morocco|Mozambique|Namibia|Niger|Nigeria|Rwanda|S\. Sudan|Saint Helena|São Tomé and Principe|Senegal|Seychelles|Sierra Leone|Somalia|Somaliland|South Africa|Sudan|Tanzania|Togo|Tunisia|Uganda|W\. Sahara|Zambia|Zimbabwe)$/;
const OCEANIA = /^(Australia|New Zealand|Fiji|Papua New Guinea|Solomon Is\.|Vanuatu|New Caledonia|Samoa|American Samoa|Tonga|Kiribati|Micronesia|Marshall Is\.|Palau|Nauru|Fr\. Polynesia|Cook Is\.|Niue|Guam|N\. Mariana Is\.|Wallis and Futuna Is\.|Norfolk Island|Pitcairn Is\.)$/;
const AMERICAS = /^(United States of America|Canada|Mexico|Guatemala|Belize|Honduras|El Salvador|Nicaragua|Costa Rica|Panama|Cuba|Jamaica|Haiti|Dominican Rep\.|Puerto Rico|Bahamas|Barbados|Trinidad and Tobago|Grenada|Saint Lucia|Dominica|St\. Vin\. and Gren\.|St\. Kitts and Nevis|Antigua and Barb\.|Aruba|Curaçao|Sint Maarten|St-Martin|St-Barthélemy|Anguilla|Montserrat|British Virgin Is\.|U\.S\. Virgin Is\.|Cayman Is\.|Turks and Caicos Is\.|Bermuda|Greenland|St\. Pierre and Miquelon|Colombia|Venezuela|Guyana|Suriname|Ecuador|Peru|Brazil|Bolivia|Paraguay|Chile|Argentina|Uruguay|Falkland Is\.)$/;
const ASIA = /^(Afghanistan|Armenia|Azerbaijan|Bahrain|Bangladesh|Bhutan|Brunei|Cambodia|China|Georgia|Hong Kong|India|Indonesia|Iran|Iraq|Israel|Japan|Jordan|Kazakhstan|Kuwait|Kyrgyzstan|Laos|Lebanon|Macao|Malaysia|Maldives|Mongolia|Myanmar|Nepal|North Korea|Oman|Pakistan|Palestine|Philippines|Qatar|Saudi Arabia|Singapore|South Korea|Sri Lanka|Syria|Taiwan|Tajikistan|Thailand|Timor-Leste|Turkmenistan|United Arab Emirates|Uzbekistan|Vietnam|Yemen|Siachen Glacier)$/;
function region(c, lng) {
  if (AFRICA.test(c)) return 'africa';
  if (OCEANIA.test(c)) return 'oceania';
  if (AMERICAS.test(c)) return 'americas';
  if (ASIA.test(c)) return 'asia';
  if (c === 'Russia') return lng < 60 ? 'europe' : 'asia';
  if (c === 'Turkey') return lng < 29.6 ? 'europe' : 'asia';
  if (c === 'Cyprus' || c === 'N. Cyprus') return 'europe';
  return 'europe';
}

// Reid wants to be able to walk at every place (2026-12-01): only places whose walk has 4+ photos
// ship. ALL=1 keeps the rest too (to give neighbors.mjs the new places before their walks exist).
// The place's name: the nearest town or city in GeoNames (cities15000, CC BY 4.0, tools/farafield/cities.json:
// [name, lat, lng, population]), preferring a much bigger one close by. (Commons' "Panoramics in X" category
// was the old source, and uploaders get it wrong.)
const CITIES = JSON.parse(fs.readFileSync(new URL('cities.json', dir), 'utf8'));
function cityNear(lat, lng) {
  const k = Math.cos((lat * Math.PI) / 180);
  const near = [];
  for (const [name, la, ln, pop] of CITIES) {
    const dy = (la - lat) * 111, dx = (((ln - lng + 540) % 360) - 180) * 111 * k;
    if (Math.abs(dy) > 30 || Math.abs(dx) > 30) continue;
    const d = Math.hypot(dx, dy);
    if (d < 30) near.push({ name, d, pop });
  }
  if (!near.length) return null;
  near.sort((a, b) => a.d - b.d);
  let best = near[0];
  for (const c of near) if (c.pop > best.pop * 5 && c.d < Math.max(4, best.d * 1.8)) best = c;
  return best.name;
}

function hasWalk(id) {
  try { return JSON.parse(fs.readFileSync(new URL(`../../public/farafield/walk/${id}.json`, dir), 'utf8')).steps.length >= 4; } catch { return false; }
}
// whole photographers and places whose cars or banners name the place in every photo (found in reviews)
const NO_ARTIST = new Set(['skysign', 'nthp_gis', 'bumbeishvili', 'mahmoud12', 'garok', 'federicodebetto', 'sarthak',
  // Panoramax producers whose cars carry banners or stickers
  'Túllio', 'Right Brace', 'burakonder']);
const NO_COUNTRY = new Set(['Turks and Caicos Is.']);
let out = cands
  .filter((c) => !reject.has(c.pageid) && !NO_ARTIST.has(c.artist) && !NO_COUNTRY.has(c.country))
  // towns and cities only: CLIP's street-with-buildings share (ml/urban.mjs), when it has been scored
  .filter((c) => isUrban(c.pageid))
  .filter((c) => process.env.ALL || hasWalk(c.pageid))
  .map((c) => ({
    id: c.pageid,
    lat: +c.lat.toFixed(6),
    lng: +c.lng.toFixed(6),
    url: c.url.split('?')[0],
    page: c.page,
    artist: c.artist,
    license: c.license,
    country: NAMES[c.country] ?? c.country,
    region: region(c.country, c.lng),
    cc: c.country,
    ...(cityNear(c.lat, c.lng) ? { place: cityNear(c.lat, c.lng) } : {}),
    // has a walk (public/farafield/walk/<id>.json from neighbors.mjs with more than one step)
    ...(hasWalk(c.pageid) ? { w: 1 } : {}),
  }));
// Panoramax places (panoramax.mjs): street-scored (no score, no entry), walkable, not rejected, at most
// PMX_CAP (40) from Panoramax in any one country
const PMX = new URL('pmx.json', dir);
const pmx = fs.existsSync(PMX) ? JSON.parse(fs.readFileSync(PMX, 'utf8')).places : [];
const PMX_CAP = Number(process.env.PMX_CAP || 40);
const fromPmx = {};
const pmxOk = (id) => !over.drop.includes(id) && (over.keep.includes(id) || (urban[id]?.urban ?? -1) >= URBAN_MIN);
for (const p of [...pmx].sort((a, b) => (urban[b.id]?.urban ?? 0) - (urban[a.id]?.urban ?? 0))) {
  if (reject.has(p.id) || NO_ARTIST.has(p.artist) || !pmxOk(p.id) || !hasWalk(p.id)) continue;
  if ((fromPmx[p.country] ?? 0) >= PMX_CAP) continue;
  fromPmx[p.country] = (fromPmx[p.country] ?? 0) + 1;
  out.push({
    id: p.id, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), url: p.url, page: p.page, artist: p.artist, license: p.license,
    country: NAMES[p.country] ?? p.country, region: region(p.country, p.lng), cc: p.country,
    ...(cityNear(p.lat, p.lng) ? { place: cityNear(p.lat, p.lng) } : {}), w: 1,
  });
}
fs.mkdirSync(new URL('../../public/farafield/', dir), { recursive: true });
fs.writeFileSync(new URL('../../public/farafield/locations.json', dir), JSON.stringify(out));
const by = {};
for (const o of out) by[o.region] = (by[o.region] ?? 0) + 1;
console.log('locations', out.length, '(Panoramax', Object.values(fromPmx).reduce((a, b) => a + b, 0) + ')', 'rejected', reject.size, by, 'countries', new Set(out.map((o) => o.country)).size);

// Country outlines for Country Streak (loaded only in that mode): Natural Earth 1:50m via
// world-atlas, coordinates rounded to 0.1° (~10 km) with repeats dropped. Each: display name, the atlas name
// the places use (cc), and rings packed as [dx, dy, dx, dy…] in tenths of a degree (see countries.ts).
const world = createRequire(import.meta.url)('world-atlas/countries-50m.json');
const shapes = [];
for (const f of feature(world, world.objects.countries).features) {
  if (!f.geometry || f.properties.name === 'Antarctica') continue;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  const rings = [];
  for (const poly of polys)
    for (const ring of poly) {
      const out = [];
      for (const [x, y] of ring) {
        const q = [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
        const l = out[out.length - 1];
        if (!l || l[0] !== q[0] || l[1] !== q[1]) out.push(q);
      }
      if (out.length < 3) continue;
      // packed: whole tenths of a degree, each point as the step from the one before
      const flat = [];
      let px = 0, py = 0;
      for (const [x, y] of out) { const ix = Math.round(x * 10), iy = Math.round(y * 10); flat.push(ix - px, iy - py); px = ix; py = iy; }
      rings.push(flat);
    }
  if (rings.length) shapes.push({ name: NAMES[f.properties.name] ?? f.properties.name, cc: f.properties.name, rings });
}
fs.writeFileSync(new URL('../../public/farafield/countries.json', dir), JSON.stringify(shapes));
console.log('country shapes', shapes.length, Math.round(fs.statSync(new URL('../../public/farafield/countries.json', dir)).size / 1024) + ' KB');
