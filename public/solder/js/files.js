// Opening and saving code: single files, whole sketch folders, .zip archives and links,
// plus writing .zip archives. Everything stays in the browser.
export const CODE_EXT = /\.(ino|pde|h|hpp|hh|c|cpp|cc|cxx|S|txt|md)$/i;
export const SKETCH_EXT = /\.(ino|h|hpp|c|cpp|cc|S)$/;

const enc = new TextEncoder();
const dec = new TextDecoder();

// ---------- zip ----------
function crc32(buf) {
  let crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    let c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function writeZip(entries) {
  const parts = [], central = []; let offset = 0;
  for (const { name, content } of entries) {
    const nameB = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nameB.length, true);
    parts.push(new Uint8Array(h.buffer), nameB, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nameB.length, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), nameB);
    offset += 30 + nameB.length + data.length;
  }
  const size = central.reduce((a, b) => a + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, entries.length, true); e.setUint16(10, entries.length, true);
  e.setUint32(12, size, true); e.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: 'application/zip' });
}

async function inflateRaw(data) {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Response(new Blob([data]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

export async function readZip(buf, keep = CODE_EXT) {
  const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('That isn’t a .zip file.');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = [];
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || name.startsWith('__MACOSX/') || /(^|\/)\./.test(name)) continue;
    const lnlen = dv.getUint16(local + 26, true), lxlen = dv.getUint16(local + 28, true);
    const start = local + 30 + lnlen + lxlen;
    const raw = u8.subarray(start, start + csize);
    if (!keep.test(name)) { files.push({ path: name, skip: true }); continue; }
    const data = method === 0 ? raw : method === 8 ? await inflateRaw(raw) : null;
    if (data) files.push({ path: name, text: dec.decode(data) });
  }
  return files;
}

// ---------- turning a pile of files into sketches ----------
// Each folder holding <folder>.ino is a sketch (the Arduino rule). Loose .ino files without such a
// folder each become their own sketch; loose .h/.cpp files join the sketch they were picked with.
export function toSketches(files) {
  files = files.filter((f) => !f.skip && f.text != null);
  const byDir = new Map();
  for (const f of files) {
    const parts = f.path.split('/').filter(Boolean);
    const name = parts.pop();
    const dir = parts.join('/');
    if (!byDir.has(dir)) byDir.set(dir, []);
    byDir.get(dir).push({ name, content: f.text.replace(/\r\n/g, '\n') });
  }
  const sketches = [];
  for (const [dir, list] of byDir) {
    const folder = dir.split('/').pop() || '';
    const sketchFiles = list.filter((f) => SKETCH_EXT.test(f.name) || /\.pde$/i.test(f.name));
    if (!sketchFiles.length) continue;
    const main = sketchFiles.find((f) => f.name.replace(/\.(ino|pde)$/i, '') === folder && /\.(ino|pde)$/i.test(f.name));
    const inos = sketchFiles.filter((f) => /\.(ino|pde)$/i.test(f.name));
    if (main) {
      sketches.push({ name: folder, files: [main, ...sketchFiles.filter((f) => f !== main)] });
    } else if (inos.length) {
      // Loose files: the first .ino leads, every other file rides along (like dropping a folder in the IDE).
      sketches.push({ name: inos[0].name.replace(/\.(ino|pde)$/i, ''), files: [inos[0], ...sketchFiles.filter((f) => f !== inos[0])] });
    } else {
      sketches.push({ name: folder || sketchFiles[0].name.replace(/\.\w+$/, ''), files: sketchFiles, noIno: true });
    }
  }
  for (const s of sketches) for (const f of s.files) f.name = f.name.replace(/\.pde$/i, '.ino');
  return sketches;
}

export async function readFileList(fileList) {
  const out = [];
  for (const f of fileList) {
    const path = f.webkitRelativePath || f.relPath || f.name;
    if (/\.zip$/i.test(f.name)) {
      const inner = await readZip(await f.arrayBuffer());
      out.push(...inner);
    } else if (CODE_EXT.test(f.name)) {
      if (f.size > 2 * 1024 * 1024) continue;
      out.push({ path, text: await f.text(), handle: f.handle });
    } else out.push({ path, skip: true });
  }
  return out;
}

// Drag and drop: files and whole folders.
export async function readDrop(dataTransfer) {
  const items = [...(dataTransfer.items || [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!items.length) return readFileList(dataTransfer.files || []);
  const files = [];
  const walk = async (entry, prefix) => {
    if (entry.isFile) {
      const f = await new Promise((res, rej) => entry.file(res, rej));
      f.relPath = prefix + f.name;
      files.push(f);
    } else if (entry.isDirectory) {
      const reader = entry.createReader();
      for (;;) {
        const batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        if (!batch.length) break;
        for (const e of batch) await walk(e, `${prefix}${entry.name}/`);
      }
    }
  };
  for (const e of items) await walk(e, '');
  return readFileList(files);
}

// Links: GitHub file/folder pages, raw files, gists, or any raw .ino/.zip URL that allows reading.
export async function readUrl(url) {
  let u = url.trim();
  const gh = u.match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/(blob|tree)\/([^/]+)\/(.+)$/);
  if (gh) {
    const [, owner, repo, kind, ref, p] = gh;
    if (kind === 'blob') u = `https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${p}`;
    else {
      const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/contents/${p}?ref=${ref}`);
      if (!r.ok) throw new Error('GitHub would not list that folder.');
      const list = await r.json();
      const files = [];
      const folder = p.split('/').pop();
      for (const it of list) {
        if (it.type === 'file' && CODE_EXT.test(it.name) && it.download_url) files.push({ path: `${folder}/${it.name}`, text: await (await fetch(it.download_url)).text() });
      }
      return files;
    }
  }
  const gist = u.match(/^https?:\/\/gist\.github\.com\/(?:[^/]+\/)?([0-9a-f]+)/);
  if (gist) {
    const r = await fetch(`https://api.github.com/gists/${gist[1]}`);
    if (!r.ok) throw new Error('GitHub would not share that gist.');
    const g = await r.json();
    return Object.values(g.files).filter((f) => CODE_EXT.test(f.filename)).map((f) => ({ path: f.filename, text: f.content }));
  }
  const r = await fetch(u).catch(() => null);
  if (!r || !r.ok) throw new Error('Couldn’t read that link. It has to be a public raw file, a GitHub file or folder, or a gist.');
  const name = decodeURIComponent(new URL(u).pathname.split('/').pop() || 'sketch.ino');
  if (/\.zip$/i.test(name)) return readZip(await r.arrayBuffer());
  return [{ path: CODE_EXT.test(name) ? name : `${name}.ino`, text: await r.text() }];
}

// ---------- saving ----------
export function download(name, blobOrText, type = 'text/plain') {
  const blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

export const canPickFiles = typeof globalThis.showOpenFilePicker === 'function';
export const canPickFolders = typeof globalThis.showDirectoryPicker === 'function';

// Open with the File System Access API so Save can write the files back where they came from.
export async function pickFilesWithHandles() {
  const handles = await window.showOpenFilePicker({
    multiple: true,
    types: [{ description: 'Arduino sketches', accept: { 'text/plain': ['.ino', '.pde', '.h', '.hpp', '.c', '.cpp', '.cc'], 'application/zip': ['.zip'] } }],
  });
  const files = [];
  for (const h of handles) { const f = await h.getFile(); f.handle = h; files.push(f); }
  return files;
}
export async function pickFolderWithHandles() {
  const dir = await window.showDirectoryPicker({ mode: 'readwrite' });
  const files = [];
  const walk = async (d, prefix, depth) => {
    for await (const [name, h] of d.entries()) {
      if (name.startsWith('.')) continue;
      if (h.kind === 'file' && CODE_EXT.test(name)) { const f = await h.getFile(); f.relPath = prefix + name; f.handle = h; files.push(f); }
      else if (h.kind === 'directory' && depth < 2) await walk(h, `${prefix}${name}/`, depth + 1);
    }
  };
  await walk(dir, `${dir.name}/`, 0);
  return { dir, files };
}

export async function writeHandle(handle, text) {
  if ((await handle.queryPermission?.({ mode: 'readwrite' })) !== 'granted') {
    if ((await handle.requestPermission?.({ mode: 'readwrite' })) !== 'granted') throw new Error('Permission to save was not given.');
  }
  const w = await handle.createWritable();
  await w.write(text); await w.close();
}

// ---------- handle storage (so saving to disk survives a reload) ----------
const DB = 'solder-handles';
function db() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('h');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
export async function putHandle(key, handle) {
  try { const d = await db(); await new Promise((res, rej) => { const t = d.transaction('h', 'readwrite'); t.objectStore('h').put(handle, key); t.oncomplete = res; t.onerror = rej; }); } catch {}
}
export async function getHandle(key) {
  try { const d = await db(); return await new Promise((res) => { const r = d.transaction('h').objectStore('h').get(key); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); } catch { return null; }
}
