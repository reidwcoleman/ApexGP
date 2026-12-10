/**
 * Your save: the profile (car, controls, settings) and the career live in this browser's storage,
 * so they're there when you close the tab and come back another day, with nothing to sign in to.
 * Each one is also mirrored into IndexedDB, and the browser is asked to keep the site's storage
 * (not clear it to free space): if the quick store comes back empty, the mirror puts it back on the
 * next load. A save code (copy, paste) moves it all to another browser or computer.
 */
export const SAVE_KEYS = ['boostball.profile', 'boostball.career', 'boostball.cbSetup'];
const DB = 'boostball-save';

let db: Promise<IDBDatabase | null> | null = null;
function open(): Promise<IDBDatabase | null> {
  db ??= new Promise((res) => {
    try {
      if (typeof indexedDB === 'undefined') return res(null);
      const rq = indexedDB.open(DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('kv');
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(null);
      rq.onblocked = () => res(null);
    } catch {
      res(null);
    }
  });
  return db;
}

/** keep a copy of `key` in the mirror (fire and forget) */
export function mirror(key: string, value: string): void {
  void open().then((d) => {
    if (!d) return;
    try {
      d.transaction('kv', 'readwrite').objectStore('kv').put(value, key);
    } catch {
      /* closing */
    }
  });
}

function getAll(d: IDBDatabase): Promise<Record<string, string>> {
  return new Promise((res) => {
    const out: Record<string, string> = {};
    try {
      const tx = d.transaction('kv', 'readonly');
      const st = tx.objectStore('kv');
      for (const k of SAVE_KEYS) {
        const rq = st.get(k);
        rq.onsuccess = () => {
          if (typeof rq.result === 'string') out[k] = rq.result;
        };
      }
      tx.oncomplete = () => res(out);
      tx.onerror = () => res(out);
    } catch {
      res(out);
    }
  });
}

/**
 * At start: ask for storage that isn't cleared, put back anything the quick store lost from the
 * mirror, and mirror whatever is only in the quick store. Never takes more than ~0.8 s.
 */
export async function restoreSave(): Promise<void> {
  try {
    void navigator.storage?.persist?.();
  } catch {
    /* not offered */
  }
  const work = (async () => {
    const d = await open();
    if (!d) return;
    const saved = await getAll(d);
    for (const k of SAVE_KEYS) {
      let have: string | null = null;
      try {
        have = localStorage.getItem(k);
      } catch {
        /* blocked */
      }
      if (have === null && saved[k] !== undefined) {
        try {
          localStorage.setItem(k, saved[k]);
        } catch {
          /* blocked */
        }
      } else if (have !== null && have !== saved[k]) mirror(k, have);
    }
  })();
  await Promise.race([work, new Promise((r) => setTimeout(r, 800))]);
}

/** everything in one code to copy somewhere safe or into another browser */
export function saveCode(): string {
  const o: Record<string, string> = {};
  for (const k of SAVE_KEYS) {
    try {
      const v = localStorage.getItem(k);
      if (v !== null) o[k] = v;
    } catch {
      /* blocked */
    }
  }
  return 'BB1.' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
}

/** load a save code (true when it was one) */
export function loadCode(code: string): boolean {
  try {
    const m = /^BB1\.([A-Za-z0-9+/=]+)$/.exec(code.trim());
    if (!m) return false;
    const o = JSON.parse(decodeURIComponent(escape(atob(m[1])))) as Record<string, string>;
    let n = 0;
    for (const k of SAVE_KEYS)
      if (typeof o[k] === 'string') {
        localStorage.setItem(k, o[k]);
        mirror(k, o[k]);
        n++;
      }
    return n > 0;
  } catch {
    return false;
  }
}
