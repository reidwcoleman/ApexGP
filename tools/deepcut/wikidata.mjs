// Builds src/deepcut/bank4.ts from Wikidata (public domain, CC0): new prompts ("Name a movie") and extra
// answers for existing ones ("Name a dog breed"). Items are ranked by how many Wikipedia language
// editions cover them (sitelinks), a fair stand-in for how well known they are: the most known come
// first, so they score as the common answers and the obscure ones as the rare catches. English labels
// plus up to two English aliases each. Raw answers are cached in --cache, so a re-run only fetches what's new.
//   node tools/deepcut/wikidata.mjs [--cache dir] [--only key]
import fs from 'node:fs';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const CACHE = arg('cache', path.join(process.env.TMPDIR || '/tmp', 'deepcut-wikidata'));
const ONLY = arg('only', '');
const OFFLINE = process.argv.includes('--offline'); // build only from the cache
const SHARD = arg('shard', ''); // "k/n": fetch only every n-th category (to the cache), for parallel runs
fs.mkdirSync(CACHE, { recursive: true });
const UA = 'DeepCutWordList/1.0 (word game answer list builder)';

// key, category chip, prompt text (new) or `+existing prompt text` (extend), the WHERE body selecting ?i,
// least sitelinks, most items
const P = (q) => `?i wdt:P31 wd:${q} .`;
const SUB = (q) => `?i wdt:P31/wdt:P279* wd:${q} .`;
const OCC = (...q) => `VALUES ?o { ${q.map((x) => 'wd:' + x).join(' ')} } ?i wdt:P106 ?o ; wdt:P31 wd:Q5 .`;
const SPECS = [
  // entertainment
  ['film2', 'Movies', 'Name a movie', `VALUES ?t { wd:Q11424 wd:Q24869 wd:Q202866 } ?i wdt:P31 ?t .`, 30, 3000],
  ['animfilm2', 'Movies', 'Name an animated movie', `VALUES ?t { wd:Q202866 wd:Q29168811 } ?i wdt:P31 ?t .`, 12, 700],
  ['scifi', 'Movies', 'Name a science fiction movie', `?i wdt:P31 wd:Q11424 ; wdt:P136 wd:Q471839 .`, 20, 600],
  ['horror', 'Movies', '+Name a horror movie', `?i wdt:P31 wd:Q11424 ; wdt:P136 wd:Q200092 .`, 15, 600],
  ['tv', 'TV', 'Name a TV show', P('Q5398426'), 25, 1500],
  ['sitcom', 'TV', '+Name a TV sitcom', `?i wdt:P31 wd:Q5398426 ; wdt:P136 wd:Q170238 .`, 10, 500],
  ['anime', 'TV', '+Name an anime', `?i wdt:P31 wd:Q63952888 .`, 12, 600],
  ['game', 'Games', 'Name a video game', P('Q7889'), 18, 2500],
  ['song', 'Music', 'Name a song', `VALUES ?t { wd:Q7366 wd:Q134556 } ?i wdt:P31 ?t .`, 22, 2500],
  ['album', 'Music', 'Name an album', P('Q482994'), 22, 1500],
  ['band', 'Music', '+Name a famous band', P('Q215380'), 18, 1500],
  ['novel2', 'Books', 'Name a novel', `?i wdt:P31 wd:Q7725634 ; wdt:P7937 wd:Q8261 .`, 20, 1500],
  ['fairy', 'Books', '+Name a fairy tale', P('Q699'), 6, 300],
  ['comicchar', 'Characters', 'Name a comic book character', P('Q1114461'), 15, 900],
  ['gamechar', 'Characters', '+Name a fictional character', P('Q1569167'), 10, 700],
  ['painting', 'Art', 'Name a famous painting', P('Q3305213'), 20, 800],
  ['website', 'Tech', 'Name a website', P('Q35127'), 35, 800],
  // people
  ['actor', 'People', '+Name a famous actor or actress', OCC('Q33999', 'Q10800557', 'Q2405480'), 60, 2500],
  ['singer', 'People', 'Name a singer', OCC('Q177220', 'Q488205'), 55, 2500],
  ['rapper', 'People', '+Name a famous rapper', OCC('Q2252262'), 22, 800],
  ['comedian', 'People', 'Name a comedian or comic actor', OCC('Q245068'), 25, 800],
  ['author', 'People', 'Name a famous writer', OCC('Q36180', 'Q6625963', 'Q49757'), 70, 2000],
  ['philosopher', 'People', 'Name a philosopher', OCC('Q4964182'), 45, 800],
  ['composer', 'People', 'Name a composer', OCC('Q36834'), 45, 800],
  ['painter', 'People', '+Name a famous painter', OCC('Q1028181'), 45, 1200],
  ['scientist', 'People', '+Name a famous scientist', OCC('Q169470', 'Q593644', 'Q864503', 'Q170790', 'Q11063', 'Q901'), 55, 1800],
  ['mathematician', 'People', 'Name a mathematician', OCC('Q170790'), 40, 700],
  ['inventor', 'People', 'Name an inventor', OCC('Q205375'), 30, 500],
  ['director', 'People', '+Name a famous movie director', OCC('Q2526255'), 45, 1200],
  ['astronaut', 'People', 'Name an astronaut', OCC('Q11631'), 25, 400],
  ['chess', 'People', 'Name a chess player', OCC('Q10873124'), 25, 400],
  ['designer', 'People', 'Name a fashion designer', OCC('Q3501317'), 25, 400],
  ['model', 'People', 'Name a supermodel', OCC('Q4610556'), 35, 500],
  ['footballer', 'Sports', '+Name a famous soccer player', OCC('Q937857'), 55, 2500],
  ['nba', 'Sports', '+Name a famous basketball player', OCC('Q3665646'), 25, 1500],
  ['tennis', 'Sports', '+Name a famous tennis player', OCC('Q10833314'), 30, 1200],
  ['baseball', 'Sports', '+Name a famous baseball player', OCC('Q10871364'), 14, 1000],
  ['hockey', 'Sports', '+Name a famous hockey player', OCC('Q11774891'), 20, 1000],
  ['boxer', 'Sports', '+Name a famous boxer', OCC('Q11338576'), 25, 700],
  ['golfer', 'Sports', '+Name a famous golfer', OCC('Q11303721'), 15, 600],
  ['nfl', 'Sports', 'Name an NFL player, past or present', OCC('Q19204627'), 10, 1200],
  ['cyclist', 'Sports', 'Name a cyclist', OCC('Q2309784'), 30, 600],
  ['swimmer', 'Sports', 'Name a swimmer', OCC('Q10843402'), 25, 600],
  ['sprinter', 'Sports', 'Name a track and field athlete', OCC('Q11513337', 'Q4009406'), 30, 900],
  ['skater', 'Sports', 'Name a figure skater', OCC('Q13219587'), 20, 400],
  ['racer', 'Sports', 'Name a racing driver', OCC('Q10841764', 'Q378622'), 25, 900],
  ['wrestler', 'Sports', '+Name a famous WWE wrestler', OCC('Q13474373'), 15, 700],
  ['ukpm', 'History', 'Name a British prime minister', `?i wdt:P39 wd:Q14211 .`, 1, 80],
  ['monarch', 'History', '+Name a famous king or queen', OCC('Q116'), 40, 1200],
  ['explorer', 'History', '+Name a famous explorer', OCC('Q11900058'), 25, 500],
  // places
  ['city', 'World', 'Name a city anywhere in the world', P('Q515'), 30, 2500],
  ['euCity', 'World', '+Name a city in Europe', `VALUES ?t { wd:Q515 wd:Q1549591 wd:Q1637706 } ?i wdt:P31 ?t ; wdt:P17 ?c . ?c wdt:P30 wd:Q46 .`, 30, 1500],
  ['asiaCity', 'World', '+Name a city in Asia', `VALUES ?t { wd:Q515 wd:Q1549591 wd:Q1637706 } ?i wdt:P31 ?t ; wdt:P17 ?c . ?c wdt:P30 wd:Q48 .`, 25, 1500],
  ['usCity', 'World', '+Name a US city', P('Q1093829'), 20, 1500],
  ['txCity', 'World', '+Name a city in Texas', `?i wdt:P31 wd:Q1093829 ; wdt:P131/wdt:P131? wd:Q1439 .`, 5, 400],
  ['caCity', 'World', '+Name a city in California', `?i wdt:P31 wd:Q1093829 ; wdt:P131/wdt:P131? wd:Q99 .`, 5, 500],
  ['flCity', 'World', '+Name a city in Florida', `?i wdt:P31 wd:Q1093829 ; wdt:P131/wdt:P131? wd:Q812 .`, 5, 400],
  ['ukTown', 'World', '+Name a city in the UK', `VALUES ?t { wd:Q515 wd:Q1549591 wd:Q3957 wd:Q21061609 } ?i wdt:P31 ?t ; wdt:P17 wd:Q145 .`, 12, 700],
  ['river', 'World', '+Name a river', P('Q4022'), 25, 1500],
  ['lake', 'World', '+Name a lake', P('Q23397'), 25, 1000],
  ['mountain', 'World', '+Name a mountain or mountain range', `VALUES ?t { wd:Q8502 wd:Q46831 } ?i wdt:P31 ?t .`, 25, 1500],
  ['island', 'World', '+Name an island', P('Q23442'), 30, 1500],
  ['volcano', 'World', '+Name a volcano', `VALUES ?t { wd:Q8072 wd:Q169358 wd:Q212057 } ?i wdt:P31 ?t .`, 12, 500],
  ['waterfall', 'World', '+Name a waterfall', P('Q34038'), 8, 400],
  ['castle', 'World', '+Name a famous castle', P('Q23413'), 15, 600],
  ['bridge', 'World', '+Name a famous bridge', `VALUES ?t { wd:Q12280 wd:Q158218 wd:Q537127 } ?i wdt:P31 ?t .`, 15, 500],
  ['desert', 'World', '+Name a desert', P('Q8514'), 10, 300],
  ['sea', 'World', '+Name an ocean or sea', `VALUES ?t { wd:Q165 wd:Q9430 wd:Q204894 } ?i wdt:P31 ?t .`, 20, 300],
  ['park', 'World', '+Name a theme park', P('Q2416723'), 8, 400],
  ['museum', 'World', 'Name a famous museum', `VALUES ?t { wd:Q33506 wd:Q207694 wd:Q17431399 } ?i wdt:P31 ?t .`, 30, 700],
  ['stadium', 'Sports', 'Name a stadium or arena', `VALUES ?t { wd:Q483110 wd:Q641226 wd:Q1076486 } ?i wdt:P31 ?t .`, 18, 800],
  ['skyscraper', 'World', 'Name a skyscraper or famous tower', `VALUES ?t { wd:Q11303 wd:Q12518 } ?i wdt:P31 ?t .`, 20, 600],
  ['church', 'World', 'Name a cathedral or famous church', `VALUES ?t { wd:Q2977 wd:Q56242215 } ?i wdt:P31 ?t .`, 25, 600],
  ['constellation', 'Science', '+Name a constellation', P('Q8928'), 10, 120],
  // nature and stuff
  ['dog', 'Animals', '+Name a dog breed', P('Q39367'), 4, 700],
  ['cat', 'Animals', '+Name a cat breed', P('Q43577'), 3, 200],
  ['horse', 'Animals', '+Name a horse breed', P('Q1160573'), 4, 500],
  ['dish', 'Food', 'Name a dish from anywhere in the world', SUB('Q746549'), 25, 2000],
  ['cheese', 'Food', '+Name a type of cheese', `?i wdt:P31|wdt:P279 wd:Q10943 .`, 6, 500],
  ['bread', 'Food', '+Name a type of bread', `?i wdt:P31|wdt:P279 wd:Q7802 .`, 8, 400],
  ['pasta', 'Food', '+Name a pasta shape', `?i wdt:P31|wdt:P279 wd:Q178 .`, 6, 300],
  ['dessert', 'Food', '+Name a dessert', `?i wdt:P31|wdt:P279 wd:Q182940 .`, 12, 600],
  ['cake', 'Food', '+Name a type of cake', `?i wdt:P31|wdt:P279 wd:Q13276 .`, 6, 400],
  ['soup', 'Food', '+Name a type of soup', `?i wdt:P31|wdt:P279 wd:Q41415 .`, 8, 400],
  ['sauce', 'Food', '+Name a sauce or condiment', `?i wdt:P31|wdt:P279 wd:Q178359 .`, 8, 400],
  ['cocktail', 'Food', 'Name a cocktail', `?i wdt:P31|wdt:P279 wd:Q134768 .`, 8, 400],
  ['mineral', 'Science', '+Name a type of rock or mineral', `VALUES ?t { wd:Q12089225 wd:Q8063 } ?i wdt:P31 ?t .`, 20, 500],
  ['instrument', 'Music', '+Name a musical instrument', `?i wdt:P279/wdt:P279? wd:Q34379 .`, 15, 600],
  ['language', 'World', '+Name a language', `VALUES ?t { wd:Q34770 wd:Q1288568 wd:Q33742 } ?i wdt:P31 ?t .`, 40, 900],
  ['currency', 'World', '+Name a currency', P('Q8142'), 25, 300],
  ['carbrand', 'Cars', '+Name a car brand', `VALUES ?t { wd:Q786820 wd:Q936518 } ?i wdt:P31 ?t .`, 12, 600],
  ['carmodel', 'Cars', 'Name a car model', P('Q3231690'), 18, 1500],
  ['boardgame', 'Games', '+Name a board game', P('Q131436'), 8, 500],
  ['cardgame', 'Games', '+Name a card game', `?i wdt:P31|wdt:P279 wd:Q142714 .`, 6, 400],
  ['sport', 'Sports', '+Name a sport', `?i wdt:P31|wdt:P279 wd:Q349 .`, 15, 700],
  ['martial', 'Sports', '+Name a martial art', `?i wdt:P31|wdt:P279 wd:Q11417 .`, 8, 300],
  ['dance', 'Entertainment', '+Name a dance', `?i wdt:P31|wdt:P279 wd:Q11639 .`, 10, 500],
  ['genre', 'Music', '+Name a music genre', P('Q188451'), 25, 1000],
  ['holiday', 'World', '+Name a holiday', `VALUES ?t { wd:Q1197685 wd:Q1445650 wd:Q15051339 } ?i wdt:P31 ?t .`, 20, 500],
  ['greekgod', 'Myths', '+Name a Greek or Roman god', `VALUES ?t { wd:Q22989102 wd:Q337547 } ?i wdt:P31 ?t .`, 15, 400],
  ['deity', 'Myths', '+Name a mythological god from any culture', `?i wdt:P31/wdt:P279? wd:Q178885 .`, 20, 900],
  ['creature', 'Myths', '+Name a mythical creature', `?i wdt:P31|wdt:P279 wd:Q2239243 .`, 15, 500],
  ['proglang', 'Tech', '+Name a programming language', P('Q9143'), 15, 500],
  ['club', 'Sports', 'Name a soccer club anywhere in the world', P('Q476028'), 45, 1500],
  ['battle', 'History', 'Name a famous battle', P('Q178561'), 35, 1000],
  ['war', 'History', 'Name a war', P('Q198'), 30, 700],
  ['empire', 'History', 'Name an empire or ancient civilization', `VALUES ?t { wd:Q48349 wd:Q28171280 wd:Q3024240 } ?i wdt:P31 ?t .`, 30, 700],
  ['bird', 'Animals', '+Name a bird', `?i wdt:P105 wd:Q7432 ; wdt:P171+ wd:Q5113 .`, 60, 1200],
  ['fish', 'Animals', 'Name a fish', `?i wdt:P105 wd:Q7432 ; wdt:P171+ wd:Q127282 .`, 45, 800],
  ['mammal', 'Animals', 'Name a mammal', `?i wdt:P105 wd:Q7432 ; wdt:P171+ wd:Q7377 .`, 70, 1500],
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function sparql(q) {
  for (let t = 0; t < 5; t++) {
    try {
      const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q), { headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(70000) });
      if (r.ok) return (await r.json()).results.bindings;
      if (r.status === 429) await sleep(30000);
      console.error(`  ${r.status}, retry ${t + 1}`);
    } catch (e) { console.error(`  ${e.name}, retry ${t + 1}`); }
    await sleep(4000 * (t + 1));
  }
  return null;
}
async function fetchSpec([key, , , where, min, lim]) {
  const file = path.join(CACHE, key + '.json');
  if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (OFFLINE) return null;
  // (labels and aliases in a second pass keeps the heavy query light)
  const rows = await sparql(`SELECT DISTINCT ?i ?n WHERE { ${where} ?i wikibase:sitelinks ?n . FILTER(?n >= ${min}) } ORDER BY DESC(?n) LIMIT ${lim}`);
  if (!rows) return null;
  const ids = rows.map((r) => r.i.value.split('/').pop());
  const n = new Map(rows.map((r) => [r.i.value.split('/').pop(), +r.n.value]));
  const items = [];
  for (let i = 0; i < ids.length; i += 400) {
    const part = ids.slice(i, i + 400);
    const lab = await sparql(`SELECT ?i ?l (GROUP_CONCAT(DISTINCT ?a; separator="|") AS ?as) WHERE { VALUES ?i { ${part.map((x) => 'wd:' + x).join(' ')} } ?i rdfs:label ?l FILTER(lang(?l)='en') OPTIONAL { ?i skos:altLabel ?a FILTER(lang(?a)='en') } } GROUP BY ?i ?l`);
    if (!lab) return null;
    for (const r of lab) items.push({ id: r.i.value.split('/').pop(), l: r.l.value, a: r.as?.value ? r.as.value.split('|') : [], n: n.get(r.i.value.split('/').pop()) });
    await sleep(800);
  }
  items.sort((a, b) => b.n - a.n);
  fs.writeFileSync(file, JSON.stringify(items));
  return items;
}

// cleaning: one game answer per item
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}+]+$/u;
function clean(s) {
  s = s.replace(/\s*\([^)]*\)\s*$/, '').replace(/[;/|]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(January|February|March|April|May|June|July|August|September|October|November|December) \d|^\d+ (January|February|March|April|May|June|July|August|September|October|November|December)/.test(s)) return '';
  if (s.length < 2 || s.length > 38 || !LATIN.test(s) || /^Q\d+$/.test(s) || /^(list|history|category) of /i.test(s)) return '';
  return s;
}
const key = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/&/g, 'and').replace(/^the /, '').replace(/[^a-z0-9]/g, '');
const KIND_SKIP = {
  // (people: skip labels that are just one common word)
  people: (l) => !/\s/.test(l) && l.length < 5,
};
function answers(items, spec) {
  const seen = new Set();
  const out = [];
  const people = spec[1] === 'People' || spec[1] === 'Sports' && spec[3].includes('P106');
  for (const it of items) {
    // (a long "Series: Part" title keeps its part: "Star Wars: Episode I – The Phantom Menace")
    let l = clean(it.l);
    // (a species labelled by its Latin name, "Ursus maritimus", goes by an English alias, "polar bear")
    const LATINNAME = /^[A-Z][a-z]+ [a-z]+$/;
    const binom = (x) => LATINNAME.test(x) && /(us|um|a|is|ae|ii?|ensis|es|ata|ina|oides|alis|aris|ix|ex|ax|os|on|io|o)$/.test(x.split(' ')[1]) && !/ (bear|cat|dog|fox|wolf|deer|seal|whale|shark|ray|eel|bass|carp|trout|cod|tuna|sparrow|crow|owl|duck|goose|hawk|eagle|jay|tit|finch|wren|gull|tern)$/i.test(x);
    if (l && binom(l)) { const en = it.a.map(clean).find((a) => a && !binom(a) && !/^[A-Z][a-z]+$/.test(a) && a.length >= 3); l = en ?? ''; }
    if (['Poponejo'].includes(l)) l = '';
    if (!l && it.l.includes(': ') && it.l.length > 38) l = clean(it.l.split(': ').slice(1).join(': ').replace(/^Episode [IVX]+ [–-] /, ''));
    if (!l || seen.has(key(l)) || (people && KIND_SKIP.people(l))) continue;
    // a person's name is also typed as just the surname: the matcher handles that, aliases add nicknames
    // ("Star Wars: Episode I – The Phantom Menace" is also "The Phantom Menace")
    const sub = l.includes(': ') ? clean(l.split(': ').slice(1).join(': ').replace(/^Episode [IVX]+ [–-] /, '')) : '';
    const al = [...new Set([...(sub.length >= 8 ? [sub] : []), ...it.a].map(clean).filter((a) => a && (a.length >= 4 || /^[A-Z0-9]{3}$/.test(a)) && a.length <= 30 && !seen.has(key(a)) && key(a) !== key(l)))].slice(0, out.length < 400 ? 2 : 1);
    for (let i = al.length - 1; i >= 0; i--) {
      const a = al[i];
      if (/[:,]/.test(a) && !/[:,]/.test(l)) al.splice(i, 1);
      else if (!/\s/.test(a) && l.split(' ').length > 1 && l.toLowerCase().split(' ').includes(a.toLowerCase()) && !/^[A-Z0-9]{2,6}$/.test(a)) al.splice(i, 1);
      else if (people && ((!/\s/.test(a) && a.length < 6) || a.split(' ').length > 2)) al.splice(i, 1);
    }
    // (an alias must share a word with the name, or be a short acronym like HIMYM: Wikidata's English
    // aliases include translations and odd mistakes)
    const lw = new Set(l.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3));
    for (let i = al.length - 1; i >= 0; i--) {
      const a = al[i];
      const ok = /^[A-Z0-9]{2,6}$/.test(a) ? a.length >= 3 : a.toLowerCase().split(/[^\p{L}\p{N}]+/u).some((w) => lw.has(w));
      if (!ok) al.splice(i, 1);
    }
    seen.add(key(l)); al.forEach((a) => seen.add(key(a)));
    out.push([l, ...al].join('/'));
  }
  return out;
}

// people whose fame is from politics or war turn up in sport and music lists (a president who played
// college football): left out of every people list but the ones about rulers
const NOT_FOR = new Set(['monarch', 'ukpm', 'explorer']);
async function rulers(spec, items) {
  const file = path.join(CACHE, spec[0] + '.pol.json');
  if (fs.existsSync(file)) return new Set(JSON.parse(fs.readFileSync(file, 'utf8')));
  if (OFFLINE) return new Set();
  const out = [];
  for (let i = 0; i < items.length; i += 400) {
    const part = items.slice(i, i + 400).map((x) => 'wd:' + x.id).join(' ');
    const rows = await sparql(`SELECT DISTINCT ?i WHERE { VALUES ?i { ${part} } VALUES ?o { wd:Q82955 wd:Q47064 wd:Q116 wd:Q372436 wd:Q189290 wd:Q30461 wd:Q48352 wd:Q1097498 } ?i wdt:P106|wdt:P39 ?o . }`);
    if (!rows) return new Set();
    rows.forEach((r) => out.push(r.i.value.split('/').pop()));
    await sleep(500);
  }
  fs.writeFileSync(file, JSON.stringify(out));
  return new Set(out);
}

const made = [], extend = [];
let total = 0;
for (const [si, spec] of SPECS.entries()) {
  if (ONLY && spec[0] !== ONLY) continue;
  if (SHARD && si % +SHARD.split('/')[1] !== +SHARD.split('/')[0]) continue;
  process.stdout.write(`${spec[0].padEnd(14)}`);
  const items = await fetchSpec(spec);
  if (!items) { console.log('FAILED'); continue; }
  let use = items;
  if (spec[3].includes('P106') && !NOT_FOR.has(spec[0])) { const bad = await rulers(spec, items); use = items.filter((x) => !bad.has(x.id)); }
  const list = answers(use, spec);
  total += list.length;
  console.log(String(list.length).padStart(5), ' ', list.slice(0, 6).join(', '));
  if (list.length < 20) continue;
  const text = spec[2];
  (text.startsWith('+') ? extend : made).push(`## ${spec[1]} | ${text.replace(/^\+/, '')}\n${list.join('; ')}\n`);
  await sleep(600);
}
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/`/g, "'").replace(/\$\{/g, '$ {');
const out = `// Made by tools/deepcut/wikidata.mjs from Wikidata (CC0). Don't edit by hand: change the tool and re-run.
// BANK4: new prompts. EXTEND: more answers for written prompts (same text), appended after the written ones.
export const BANK4 = \`
${esc(made.join('\n'))}\`;
export const EXTEND = \`
${esc(extend.join('\n'))}\`;
`;
if (!ONLY && !SHARD && !process.argv.includes('--dry')) fs.writeFileSync(new URL('../../src/deepcut/bank4.ts', import.meta.url), out);
console.log(`\n${made.length} new prompts, ${extend.length} extended, ${total} answers, ${(out.length / 1024).toFixed(0)} KB`);
