// The Library Manager without a server: Arduino's library index (packed with the page by
// scripts/build-offline.mjs), downloads straight from Arduino, kept in this browser (libstore.js).
import './libstore.js';
import { readZip } from './files.js';

const Store = globalThis.LibStore;
const HOST = 'https://downloads.arduino.cc/libraries/';
const KEEP = /(^|\/)library\.properties$|\.(c|cpp|cc|cxx|S|h|hh|hpp|hxx|inc|ipp|tpp|txx|inl|def|ino|pde)$/i;

export const newer = (a, b) => {
  const k = (v) => v.split(/[-+]/)[0].split('.').map((x) => parseInt(x, 10) || 0), x = k(a), y = k(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0);
  return /-/.test(a) - /-/.test(b); // a pre-release comes after its release
};
/** Arduino's index ({ libraries: [one entry per release] }) to one short row per library that can run on an AVR board. */
export function compactIndex(raw) {
  const by = new Map();
  for (const l of raw.libraries) { if (!by.has(l.name)) by.set(l.name, []); by.get(l.name).push(l); }
  const rows = [];
  for (const [name, rel] of by) {
    rel.sort((a, b) => newer(a.version, b.version));
    const l = rel[0], arch = l.architectures || [];
    if (arch.length && !arch.some((a) => /^(avr|\*)$/.test(a)) || !l.url.startsWith(HOST)) continue;
    const at = l.url.slice(HOST.length), strip = (t) => (t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    // headers whose library can't be guessed from their name
    const flat = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), odd = (l.providesIncludes || []).filter((h) => flat(h.replace(/\.\w+$/, '')) !== flat(name)).slice(0, 8);
    // older versions whose file is named the same way (nearly all): the address needs only the version
    const versions = rel.filter((r) => r.url === l.url.replace(l.version, r.version)).slice(0, 25).map((r) => r.version);
    rows.push([name, l.version, strip(l.author).replace(/\s*<[^>]*>/g, ''), strip(l.sentence), strip(l.paragraph).slice(0, 240), l.website || '', l.category || '', (l.types || []).join('|'), at, l.checksum?.replace('SHA-256:', '') || '', l.size || 0, versions.slice(1), ...(odd.length ? [odd] : [])]);
  }
  return rows.sort((a, b) => a[0].localeCompare(b[0]));
}
const entry = (r) => ({ name: r[0], version: r[1], author: r[2], sentence: r[3], paragraph: r[4], website: r[5], category: r[6], types: r[7].split('|'), at: r[8], sha: r[9], size: r[10], versions: [r[1], ...r[11]] });

export class LocalLibs {
  /** json(path): a file of public/avr. */
  constructor(json) { this.json = json; this.data = null; }
  load() { return (this.data ||= this.json('libs.json').catch((e) => { this.data = null; throw e; })); }
  async installed() {
    const { builtin } = await this.load(), mine = await Store.all().catch(() => []), names = new Set(mine.map((l) => l.name));
    return [...mine.map((l) => ({ name: l.name, version: l.version || '?', sentence: l.sentence, author: l.author.replace(/\s*<[^>]*>/g, ''), website: l.website, includes: l.includes, location: 'user', removable: true })), ...builtin.filter((l) => !names.has(l.name))].sort((a, b) => a.name.localeCompare(b.name));
  }
  async search({ q = '', type = '', topic = '' }) {
    const { libs } = await this.load(), have = new Map((await this.installed()).map((l) => [l.name, l.version]));
    const words = q.toLowerCase().split(/\s+/).filter(Boolean), hits = [];
    for (const r of libs) {
      if (topic && r[6] !== topic) continue;
      if (type === 'Installed' ? !have.has(r[0]) : type === 'Updatable' ? !have.has(r[0]) || newer(have.get(r[0]), r[1]) <= 0 : type && !r[7].split('|').includes(type)) continue;
      const name = r[0].toLowerCase(), flat = name.replace(/[^a-z0-9]/g, ''), text = `${name} ${flat} ${r[2]} ${r[3]} ${r[4]}`.toLowerCase();
      if (!words.every((w) => text.includes(w))) continue;
      const s = q.toLowerCase(), f = s.replace(/[^a-z0-9]/g, '');
      const rank = !q ? 5 : name === s || flat === f ? 0 : name.startsWith(s) || flat.startsWith(f) ? 1 : name.split(/[^a-z0-9]+/).some((w) => w.startsWith(s)) ? 1.3 : name.includes(s) ? 2 : words.every((w) => name.includes(w)) ? 3 : 4;
      hits.push([rank - (r[7] === 'Arduino' || r[7] === 'Recommended' ? 0.5 : 0) - (have.has(r[0]) ? 0.5 : 0), r]);
    }
    hits.sort((a, b) => a[0] - b[0] || a[1][0].localeCompare(b[1][0]));
    return hits.slice(0, 80).map(([, r]) => { const { at, sha, size, ...e } = entry(r); return { ...e, installed: have.get(e.name) || null }; });
  }
  /** The library most likely to hold a header: FastLED.h to FastLED. */
  async forHeader(h) {
    const { libs } = await this.load(), flat = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, ''), stem = flat(h.replace(/\.\w+$/, '').split('/').pop());
    const good = (r) => (/Arduino|Recommended|Partner/.test(r[7]) ? -1 : 0) - r[11].length / 100;
    const c = libs.map((r) => [flat(r[0]) === stem ? 0 : r[12]?.includes(h) ? 1 : flat(r[0]) === `${stem}library` || flat(r[0]) === `${stem}arduino` || flat(r[0]) === `arduino${stem}` ? 2 : 9, r]).filter((x) => x[0] < 9);
    return c.sort((a, b) => a[0] - b[0] || good(a[1]) - good(b[1]))[0]?.[1][0] || null;
  }
  /** Download, check, unpack and keep a library, and the ones it depends on. */
  async install(name, version, log = () => {}, done = new Set()) {
    if (done.has(name)) return; done.add(name);
    const { libs } = await this.load(), r = libs.find((x) => x[0] === name);
    if (!r) throw new Error(`${name} isn’t in Arduino’s library list for this board.`);
    const e = entry(r), v = version || e.version;
    if (!e.versions.includes(v)) throw new Error(`${name} has no version ${v}.`);
    log(`Downloading ${name}@${v}...`);
    let res; try { res = await fetch(HOST + e.at.replace(e.version, v)); } catch { throw new Error('Couldn’t reach Arduino’s library downloads. Check the connection (a school or work network may block downloads.arduino.cc).'); }
    if (!res.ok) throw new Error(`Arduino’s server doesn’t have ${name} ${v} (${res.status}).`);
    const buf = await res.arrayBuffer();
    if (v === e.version && e.sha) {
      const got = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
      if (got !== e.sha) throw new Error(`The download of ${name} arrived damaged. Try again.`);
    }
    log(`Installing ${name}@${v}...`);
    const lib = { ...Store.fromFiles(await readZip(buf, KEEP), name), name, version: v };
    const have = new Set((await this.installed()).map((l) => l.name));
    for (const d of lib.depends) if (!have.has(d)) { if (libs.some((x) => x[0] === d)) await this.install(d, null, log, done); else log(`${name} also asks for ${d}, which isn’t available for this board.`); }
    await Store.put(lib);
    navigator.storage?.persist?.().catch(() => {});
    log(`Installed ${name}@${v}`);
  }
  async addZip(fileName, buf, log = () => {}) {
    const lib = Store.fromFiles(await readZip(buf, KEEP), fileName.replace(/\.zip$/i, ''));
    if (lib.architectures.length && !lib.architectures.some((a) => /^(avr|\*)$/.test(a))) log(`Note: ${lib.name} says it is for ${lib.architectures.join(', ')} boards.`);
    const have = new Set((await this.installed()).map((l) => l.name)), { libs } = await this.load();
    for (const d of lib.depends) if (!have.has(d) && libs.some((x) => x[0] === d)) await this.install(d, null, log);
    await Store.put(lib);
    navigator.storage?.persist?.().catch(() => {});
    log(`Installed ${lib.name}`);
    return lib;
  }
  uninstall(name) { return Store.remove(name); }
  /** Examples of the installed libraries, as the File › Examples menu wants them. */
  async examples() {
    const out = [];
    for (const l of await Store.all().catch(() => [])) for (const f of Object.keys(l.examples)) {
      const m = /^(.*\/)?([^/]+)\/([^/]+)\.ino$/.exec(f);
      if (m && m[2] === m[3]) out.push({ path: ['Examples from Custom Libraries', l.name, ...(m[1] || '').split('/').filter(Boolean)], name: m[2], ref: `mine:${l.name}:${m[1] || ''}${m[2]}` });
    }
    return out.sort((a, b) => a.ref.localeCompare(b.ref));
  }
  async example(ref) {
    const [, lib, dir] = /^mine:([^:]*):(.*)$/.exec(ref), l = (await Store.all()).find((x) => x.name === lib), name = dir.split('/').pop(), files = {};
    if (!l) throw new Error(`${lib} isn’t installed any more.`);
    files[`${name}.ino`] = l.examples[`${dir}/${name}.ino`];
    for (const [f, t] of Object.entries(l.examples)) if (f.startsWith(`${dir}/`) && !f.slice(dir.length + 1).includes('/')) files[f.slice(dir.length + 1)] ??= t;
    return { name, files };
  }
}
