#!/usr/bin/env node
// Builds the Movies page's catalogue (public/movies/films.json + posters): full films that are free to show.
//   - made in 1930 or before: in the US public domain by age
//   - later ones: only if Wikipedia's "List of films in the public domain in the United States" has them
//   - OPEN: films their makers released under Creative Commons
// Anything else does not go in: the Internet Archive takes uploads from anybody, so being there proves nothing.
// For each film the best two copies on the Internet Archive are picked by hand-written rules and their files checked
// (an H.264 MP4 of about the right length). Words and posters come from Wikipedia / Wikimedia Commons (free images only).
//   node tools/movies/build.mjs [--only "Title"]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sharp = createRequire(path.join(process.env.KILN_ROOT ?? path.join(process.env.HOME, 'Kiln'), 'package.json'))('sharp');
const OUT = path.join(ROOT, 'public/movies');
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const UA = { 'user-agent': 'movie-catalog-builder/1.0' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// (answers are kept in node_modules/.cache/movies, and Wikimedia is asked one thing at a time, as it wishes)
const CACHE = path.join(ROOT, 'node_modules/.cache/movies');
fs.mkdirSync(CACHE, { recursive: true });
let wiki = Promise.resolve();
async function get(u, kind = 'json') {
  const at = path.join(CACHE, crypto.createHash('sha1').update(u).digest('hex'));
  const open = (b) => (kind === 'json' ? JSON.parse(b.toString()) : b);
  if (fs.existsSync(at)) return open(fs.readFileSync(at));
  const ask = async () => {
    for (let i = 0; i < 7; i++) {
      let wait = 1200 * 2 ** i;
      try {
        const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(40000) });
        if (r.ok) { const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(at, b); return open(b); }
        if (r.status === 404) return null;
        wait = Math.max(wait, 1000 * (+r.headers.get('retry-after') || 0));
      } catch { /* again */ }
      await sleep(wait);
    }
    throw new Error('gave up on ' + u);
  };
  if (!/wiki[pm]edia\.org/.test(u)) return ask();
  const mine = wiki.then(() => sleep(250)).then(ask);
  wiki = mine.catch(() => undefined);
  return mine;
}
// title | year | shelf | Wikipedia page when the title alone is ambiguous
const FILMS = `
Night of the Living Dead|1968|Horror
House on Haunted Hill|1959|Horror
Carnival of Souls|1962|Horror
The Last Man on Earth|1964|Horror|The Last Man on Earth (1964 film)
The Little Shop of Horrors|1960|Horror
White Zombie|1932|Horror|White Zombie (film)
The Vampire Bat|1933|Horror
Dementia 13|1963|Horror
The Terror|1963|Horror|The Terror (1963 film)
A Bucket of Blood|1959|Horror
The Bat|1959|Horror|The Bat (1959 film)
The Devil Bat|1940|Horror
The Brain That Wouldn't Die|1962|Horror
The Screaming Skull|1958|Horror
Nosferatu|1922|Horror
The Phantom of the Opera|1925|Horror|The Phantom of the Opera (1925 film)
The Cabinet of Dr. Caligari|1920|Horror
The Cat and the Canary|1927|Horror|The Cat and the Canary (1927 film)
Häxan|1922|Horror
Dr. Jekyll and Mr. Hyde|1920|Horror|Dr. Jekyll and Mr. Hyde (1920 Paramount film)
The Golem|1920|Horror|The Golem: How He Came into the World
Faust|1926|Horror|Faust (1926 film)
The Man Who Laughs|1928|Horror|The Man Who Laughs (1928 film)
Charade|1963|Thrillers|Charade (1963 film)
D.O.A.|1950|Thrillers|D.O.A. (1950 film)
Detour|1945|Thrillers|Detour (1945 film)
The Stranger|1946|Thrillers|The Stranger (1946 film)
Scarlet Street|1945|Thrillers
The Hitch-Hiker|1953|Thrillers|The Hitch-Hiker (1953 film)
Kansas City Confidential|1952|Thrillers
Suddenly|1954|Thrillers|Suddenly (1954 film)
Quicksand|1950|Thrillers|Quicksand (1950 film)
Impact|1949|Thrillers|Impact (1949 film)
Too Late for Tears|1949|Thrillers
The Strange Love of Martha Ivers|1946|Thrillers
The Man with the Golden Arm|1955|Thrillers
The Red House|1947|Thrillers|The Red House (film)
He Walked by Night|1948|Thrillers
The Big Combo|1955|Thrillers
Woman on the Run|1950|Thrillers
The Lodger|1927|Thrillers|The Lodger: A Story of the London Fog
His Girl Friday|1940|Comedy
My Man Godfrey|1936|Comedy
Nothing Sacred|1937|Comedy|Nothing Sacred (film)
Topper Returns|1941|Comedy
At War with the Army|1950|Comedy
Father's Little Dividend|1951|Comedy
The Front Page|1931|Comedy|The Front Page (1931 film)
Africa Screams|1949|Comedy
The Inspector General|1949|Comedy|The Inspector General (1949 film)
Jack and the Beanstalk|1952|Comedy|Jack and the Beanstalk (1952 film)
The Flying Deuces|1939|Comedy
Utopia|1951|Comedy|Atoll K
The General|1926|Comedy|The General (1926 film)
Sherlock Jr.|1924|Comedy
Steamboat Bill, Jr.|1928|Comedy
The Cameraman|1928|Comedy
Seven Chances|1925|Comedy
Our Hospitality|1923|Comedy
The Navigator|1924|Comedy|The Navigator (1924 film)
College|1927|Comedy|College (1927 film)
The Kid|1921|Comedy|The Kid (1921 film)
The Gold Rush|1925|Comedy
The Circus|1928|Comedy|The Circus (1928 film)
Safety Last!|1923|Comedy
The Freshman|1925|Comedy|The Freshman (1925 film)
Speedy|1928|Comedy|Speedy (film)
Girl Shy|1924|Comedy
It|1927|Comedy|It (1927 film)
Metropolis|1927|Sci-fi & fantasy|Metropolis (1927 film)
A Trip to the Moon|1902|Sci-fi & fantasy
The Lost World|1925|Sci-fi & fantasy|The Lost World (1925 film)
20,000 Leagues Under the Sea|1916|Sci-fi & fantasy|20,000 Leagues Under the Sea (1916 film)
Aelita|1924|Sci-fi & fantasy
Woman in the Moon|1929|Sci-fi & fantasy
The Thief of Bagdad|1924|Sci-fi & fantasy|The Thief of Bagdad (1924 film)
Gulliver's Travels|1939|Sci-fi & fantasy|Gulliver's Travels (1939 film)
Teenagers from Outer Space|1959|Sci-fi & fantasy
Santa Claus Conquers the Martians|1964|Sci-fi & fantasy
The Wasp Woman|1959|Sci-fi & fantasy
Attack of the Giant Leeches|1959|Sci-fi & fantasy
The Killer Shrews|1959|Sci-fi & fantasy
The Phantom Planet|1961|Sci-fi & fantasy
Voyage to the Prehistoric Planet|1965|Sci-fi & fantasy
The Amazing Transparent Man|1960|Sci-fi & fantasy
Wings|1927|Adventure|Wings (1927 film)
The Mark of Zorro|1920|Adventure|The Mark of Zorro (1920 film)
Robin Hood|1922|Adventure|Robin Hood (1922 film)
The Black Pirate|1926|Adventure
The Son of the Sheik|1926|Adventure
The Great Train Robbery|1903|Adventure|The Great Train Robbery (1903 film)
The Iron Horse|1924|Adventure|The Iron Horse (film)
Angel and the Badman|1947|Adventure
Santa Fe Trail|1940|Adventure|Santa Fe Trail (film)
The Fast and the Furious|1955|Adventure|The Fast and the Furious (1954 film)
The Snows of Kilimanjaro|1952|Adventure|The Snows of Kilimanjaro (1952 film)
Cyrano de Bergerac|1950|Adventure|Cyrano de Bergerac (1950 film)
Tarzan of the Apes|1918|Adventure|Tarzan of the Apes (1918 film)
A Star Is Born|1937|Drama & romance|A Star Is Born (1937 film)
Meet John Doe|1941|Drama & romance
Penny Serenade|1941|Drama & romance
A Farewell to Arms|1932|Drama & romance|A Farewell to Arms (1932 film)
Of Human Bondage|1934|Drama & romance|Of Human Bondage (1934 film)
Love Affair|1939|Drama & romance|Love Affair (1939 film)
Made for Each Other|1939|Drama & romance|Made for Each Other (1939 film)
The Last Time I Saw Paris|1954|Drama & romance
Royal Wedding|1951|Drama & romance
Second Chorus|1940|Drama & romance
Till the Clouds Roll By|1946|Drama & romance
Becky Sharp|1935|Drama & romance
Algiers|1938|Drama & romance|Algiers (1938 film)
The Bigamist|1953|Drama & romance|The Bigamist (1953 film)
Reefer Madness|1936|Drama & romance
Sunrise|1927|Drama & romance|Sunrise: A Song of Two Humans
The Passion of Joan of Arc|1928|Drama & romance
Pandora's Box|1929|Drama & romance|Pandora's Box (1929 film)
Battleship Potemkin|1925|Drama & romance
Man with a Movie Camera|1929|Drama & romance
The Last Laugh|1924|Drama & romance|The Last Laugh (1924 film)
Greed|1924|Drama & romance|Greed (1924 film)
The Big Parade|1925|Drama & romance
Intolerance|1916|Drama & romance|Intolerance (film)
The Hunchback of Notre Dame|1923|Drama & romance|The Hunchback of Notre Dame (1923 film)
Ben-Hur|1925|Drama & romance|Ben-Hur (1925 film)
The Ten Commandments|1923|Drama & romance|The Ten Commandments (1923 film)
The Wind|1928|Drama & romance|The Wind (1928 film)
Broken Blossoms|1919|Drama & romance
The Sheik|1921|Drama & romance|The Sheik (film)
Nanook of the North|1922|Drama & romance`.trim().split('\n').map((l) => { const [title, year, shelf, page] = l.split('|'); return { title, year: +year, shelf, page: page ?? title }; });
// Creative Commons films, with the copy their makers (or the Archive's own staff) put up and the licence they chose
const OPEN = `
Sintel|2010|Sintel|CC BY 3.0|Sintel
Big Buck Bunny|2008|BigBuckBunny_124|CC BY 3.0|Big Buck Bunny
Tears of Steel|2012|Tears-of-Steel|CC BY 3.0|Tears of Steel
Elephants Dream|2006|ElephantsDream|CC BY 2.5|Elephants Dream
Sita Sings the Blues|2008|Sita_Sings_the_Blues|CC0|Sita Sings the Blues`.trim().split('\n').map((l) => { const [title, year, id, licence, page] = l.split('|'); return { title, year: +year, shelf: 'Animation', page, id, licence }; });

// running times the pages give in feet, reels or several versions
const MINS = { Metropolis: 110, Nosferatu: 88, 'A Trip to the Moon': 13, Wings: 140, 'The Kid': 60, 'The Circus': 70, It: 74, Greed: 135, 'Tears of Steel': 12, 'Elephants Dream': 11, 'Sita Sings the Blues': 82, 'The Red House': 100, Aelita: 104, 'The Thief of Bagdad': 149, 'Teenagers from Outer Space': 86, 'Becky Sharp': 84, 'The Great Train Robbery': 12, 'The Wind': 79 };

// the free picture Wikipedia has is no poster (or doesn't crop to one): check.mjs takes a still instead
const STILL = new Set(['Nosferatu', 'A Trip to the Moon', 'Becky Sharp', "Father's Little Dividend"]);

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/&/g, 'and').replace(/^(the|a|an) /, '').replace(/[^a-z0-9]+/g, ' ').trim();

// ---------- the allow list ----------
const listText = (await get('https://en.wikipedia.org/w/api.php?action=parse&page=List_of_films_in_the_public_domain_in_the_United_States&prop=wikitext&format=json&redirects=1')).parse.wikitext['*'];
const allowed = new Map();
for (const row of listText.split(/\n\|-/)) {
  const m = row.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
  const clean = row.replace(/\{\{efn[\s\S]*?\}\}(?=\s*\|\|)/g, '').replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '');
  const y = clean.match(/\|\|\s*((?:18|19|20)\d\d)/) ?? clean.match(/\b((?:18|19)\d\d)\b/);
  if (m && y) { allowed.set(norm(m[1].replace(/ \(.*\)$/, '')), +y[1]); if (m[2]) allowed.set(norm(m[2]), +y[1]); }
}
console.log(`Wikipedia lists ${allowed.size} titles`);
const free = (f) => f.licence ?? (f.year <= 1930 ? 'Public domain (1930 or earlier)' : Math.abs((allowed.get(norm(f.title)) ?? allowed.get(norm(f.page.replace(/ \(.*\)$/, ''))) ?? 0) - f.year) <= 1 ? 'Public domain' : null);

// ---------- copies ----------
// new restorations, scores, colourings and commentaries can have owners of their own even when the film doesn't
const BAD = /moroder|relampago|relámpago|vose|4-k|web.?rip|web.?dl|dailymotion|youtube|movie ?powder|restor|remaster|criterion|kino|blu.?ray|bluray|brrip|bdrip|colou?ri[sz]|commentary|trailer|clip|extrait|excerpt|rifftrax|mst3k|mystery science|svengoolie|elvira|horror host|soundtrack|score|podcast|review|audio|radio|reaction|reup|remux|4k|subtit|sub\b|spanish|espa|italian|french|german|dubbed|doblad|legendado|part ?[0-9]|reel|scene|fan ?edit|remix|double feature|marathon|tcm|turner|episode|season|short version|abridged|mma|8mm/i;
/** a year other than the film's own (a remake, a rip of another version); upload dates are longer runs of digits */
const wrongYear = (t, f) => [...t.matchAll(/(?<![0-9])((?:18|19|20)[0-9]{2})(?![0-9])/g)].some((m) => Math.abs(+m[1] - f.year) > 2);
async function copies(f, want) {
  const ids = [];
  if (f.id) ids.push(f.id);
  else {
    const q = `mediatype:movies AND title:(${f.title.replace(/[^\p{L}\p{N}' ]+/gu, ' ')}) AND -collection:(tvarchive OR opensource_audio)`;
    const r = await get('https://archive.org/advancedsearch.php?' + new URLSearchParams([['q', q], ...['identifier', 'title', 'year', 'date', 'downloads', 'collection'].map((x) => ['fl[]', x]), ['sort[]', 'downloads desc'], ['rows', '80'], ['output', 'json']]));
    const n = norm(f.title);
    for (const d of r?.response?.docs ?? []) {
      const t = String(d.title), y = +(d.year ?? String(d.date ?? '').slice(0, 4)) || +(t.match(/\b(19\d\d)\b/)?.[1] ?? 0);
      const nt = norm(t.replace(/\(.*?\)|\[.*?\]/g, ' '));
      if (BAD.test(t) || BAD.test(d.identifier) || wrongYear(t, f) || wrongYear(d.identifier, f) || (y && Math.abs(y - f.year) > 1) || (!y && n.split(' ').length < 2)) continue;
      const rest = nt.replace(n, '').replace(/\b(19\d\d|full|movie|film|hd|the|a|horror|silent|classic|1080p|720p|english|public domain)\b/g, '').trim();
      if (!nt.includes(n) || rest.split(' ').filter(Boolean).length > (n.split(' ').length > 2 ? 4 : 2)) continue;
      ids.push(d.identifier);
    }
  }
  const good = [];
  for (const id of ids.slice(0, 16)) {
    const m = await get('https://archive.org/metadata/' + id);
    if (!m?.files || m.is_dark || m.metadata?.['access-restricted-item']) continue;
    const v = m.files.filter((x) => /\.mp4$/i.test(x.name) && /h\.?264|mpeg4|mp4/i.test(x.format ?? '') && +x.size > 2e6 && (f.id || !(BAD.test(x.name) || wrongYear(x.name, f)))).map((x) => {
      const p = String(x.length ?? '0').split(':').map(Number); // seconds, or h:mm:ss
      return { f: x.name, s: p.reduce((a, b) => a * 60 + b, 0), b: +x.size, h: +x.height || 0 };
    });
    if (v.length > 6 && !f.id) continue; // a box of many things
    const full = v.filter((x) => x.s > want * 0.82 && x.s < want * 1.2 && x.h <= 1100 && (x.b * 8) / x.s < 5.5e6);
    if (!full.length) continue;
    // the sharpest that still streams on an ordinary connection
    const rate = (x) => (x.b * 8) / x.s / 1e6;
    full.sort((a, b) => (rate(a) > 4.5) - (rate(b) > 4.5) || Math.min(b.h, 1080) - Math.min(a.h, 1080) || b.b - a.b);
    const best = full[0];
    good.push({ src: `${id}/${best.f}`, s: Math.round(best.s), h: best.h, r: +rate(best).toFixed(2) });
    if (good.length >= 4) break;
  }
  good.sort((a, b) => (a.r > 4.5) - (b.r > 4.5) || Math.min(b.h, 720) - Math.min(a.h, 720));
  return good.slice(0, 2);
}

// ---------- words and posters ----------
async function words(f) {
  const r = await get('https://en.wikipedia.org/w/api.php?' + new URLSearchParams({ action: 'query', titles: f.page, redirects: 1, prop: 'extracts|pageimages|description|revisions', exintro: 1, explaintext: 1, exsentences: 3, piprop: 'thumbnail|name', pithumbsize: 600, pilicense: 'free', rvprop: 'content', rvsection: 0, rvslots: 'main', format: 'json', formatversion: 2 }));
  const p = r?.query?.pages?.[0];
  if (!p || p.missing) return null;
  const box = p.revisions?.[0]?.slots?.main?.content ?? '';
  const field = (k) => box.match(new RegExp(`\\|\\s*${k}\\s*=([\\s\\S]*?)\\n\\s*\\|`))?.[1] ?? '';
  const plain = (s) => s.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{(?:plainlist|ubl|unbulleted list|flatlist|hlist)\s*\|?/gi, '').replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1').replace(/\{\{[^{}]*\}\}/g, '').replace(/<br\s*\/?>|\*|\n|\|/gi, '\u0001').replace(/[{}']{2,}/g, '').split('\u0001').map((x) => x.replace(/\(.*?\)/g, '').replace(/<[^>]*>/g, '').trim()).filter((x) => x.length > 2 && !/[:=]|directors?$/i.test(x));
  const mins = [...field('runtime').matchAll(/(\d{1,3})(?:[–-]\d+)?\s*(?:min|\|)/g)].map((m) => +m[1]);
  return { about: p.extract?.replace(/\s*\([^()]*(?:listen|pronounced|lit\.)[^()]*\)/g, '').replace(/\s+/g, ' ').trim(), by: plain(field('director')).slice(0, 2).join(' & '), cast: plain(field('starring')).slice(0, 3), mins: mins[0] ?? 0, poster: p.thumbnail?.source, image: p.pageimage };
}

const old = fs.existsSync(path.join(OUT, 'films.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'films.json'))).films : [];
const films = only ? old.filter((f) => f.title !== only) : [], left = [];
const todo = [...FILMS, ...OPEN].filter((f) => !only || f.title === only);
const work = async () => {
  for (let f; (f = todo.shift());) {
    const why = free(f);
    if (!why) { left.push(`${f.title} (${f.year}): not on the public-domain list`); continue; }
    const w = await words(f);
    if (!w) { left.push(`${f.title}: no Wikipedia page "${f.page}"`); continue; }
    w.mins = MINS[f.title] ?? w.mins;
    if (!w.mins) { left.push(`${f.title}: no running time to check a copy against`); continue; }
    const c = await copies(f, w.mins * 60);
    if (!c.length) { left.push(`${f.title}: no copy of about ${w.mins} min`); continue; }
    const id = norm(f.title).replace(/ /g, '-') + '-' + f.year;
    let poster = false;
    const img = (w.poster && (await get(w.poster, 'raw'))) || (await get('https://archive.org/services/img/' + c[0].src.split('/')[0], 'raw'));
    if (img) { try { await sharp(img).resize(400, 600, { fit: 'cover', position: 'attention', withoutEnlargement: false }).webp({ quality: 76 }).toFile(path.join(OUT, 'posters', id + '.webp')); poster = true; } catch { /* drawn by the page */ } }
    films.push({ id, title: f.title, year: f.year, shelf: f.shelf, by: w.by, cast: w.cast, mins: w.mins, about: w.about, free: why, page: f.page, art: w.poster && !STILL.has(f.title) ? w.image : null, poster, copies: c });
    process.stdout.write('.');
  }
};
await Promise.all([work(), work(), work(), work()]);
const order = [...FILMS, ...OPEN].map((f) => f.title + f.year);
films.sort((a, b) => order.indexOf(a.title + a.year) - order.indexOf(b.title + b.year));
fs.writeFileSync(path.join(OUT, 'films.json'), JSON.stringify({ built: new Date().toISOString().slice(0, 10), films }));
const keep = new Set(films.map((f) => f.id + '.webp'));
for (const p of fs.readdirSync(path.join(OUT, 'posters'))) if (!keep.has(p)) fs.rmSync(path.join(OUT, 'posters', p));
console.log(`\n${films.length} films; ${films.filter((f) => f.art).length} with a real poster, ${films.filter((f) => f.copies.length > 1).length} with a spare copy\nleft out:\n  ${left.join('\n  ')}`);
