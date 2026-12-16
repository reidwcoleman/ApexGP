/**
 * Accounts: a name and a password, and the game's progress kept with them (Firebase Auth + Firestore, spoken to
 * over plain REST: no SDK to download). Every save the game keeps in localStorage (saltwater.<thing>.v1) goes up as
 * one document, saves/<uid>, readable and writable by that player alone (firebase-saves/firestore.rules).
 *  - signing in on a new computer brings the progress down and starts the game from it
 *  - while signed in, what changed goes up once a minute and when the tab is closed or hidden
 *  - an account made in the middle of a game takes that game's progress with it
 */

const KEY = 'AIzaSyBN_QSAgkfikzuJ5WgKNMc_lstIniakVEE';
const DOC = 'https://firestore.googleapis.com/v1/projects/saltwater-saves-rc26/databases/(default)/documents/saves/';
const AUTH = 'https://identitytoolkit.googleapis.com/v1/accounts:';
const SESSION = 'saltwater.account';
/** a save the game keeps (and only those: the session, the pack cache and the like stay on this computer) */
const SAVED = /^saltwater\.[a-z]+\.v\d+$/;

interface Session {
  uid: string;
  name: string;
  refresh: string;
  /** what was last sent up or brought down, and when */
  hash?: string;
  at?: number;
}

let session: Session | null = null;
try {
  session = JSON.parse(localStorage.getItem(SESSION) ?? 'null');
} catch {
  session = null;
}
let idToken = '', idUntil = 0;
/** set while the page reloads into another save: nothing more is written or sent */
let frozen = false;
const keep = () => {
  try {
    if (session) localStorage.setItem(SESSION, JSON.stringify(session));
    else localStorage.removeItem(SESSION);
  } catch {
    /* private mode */
  }
};

export const account = {
  get name() {
    return session?.name ?? null;
  },
  /** set by the game: write its own saves before a snapshot is taken */
  beforeSnapshot: null as null | (() => void),
  /** shown after each sync: 'saved' | 'offline' */
  status: '' as '' | 'saved' | 'saving' | 'offline',
  onStatus: null as null | (() => void),
};

/** every save the game keeps, as one object */
function snapshot(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (SAVED.test(k)) out[k] = localStorage.getItem(k)!;
    }
  } catch {
    /* no storage */
  }
  return out;
}
function apply(data: Record<string, string>) {
  try {
    for (const k of Object.keys(snapshot())) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(data)) if (SAVED.test(k) && typeof v === 'string') localStorage.setItem(k, v);
  } catch {
    /* no storage */
  }
}
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36) + s.length;
}

const within = <T,>(p: Promise<T>, ms: number): Promise<T> => Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

/** what a player sees when the account service says no */
function why(code: string): string {
  if (/EMAIL_EXISTS/.test(code)) return 'That name is taken. Pick another, or sign in.';
  if (/EMAIL_NOT_FOUND|INVALID_PASSWORD|INVALID_LOGIN_CREDENTIALS|INVALID_EMAIL/.test(code)) return 'That name and password don’t match.';
  if (/WEAK_PASSWORD/.test(code)) return 'The password needs at least 6 characters.';
  if (/TOO_MANY_ATTEMPTS/.test(code)) return 'Too many tries. Wait a minute and try again.';
  if (/USER_DISABLED/.test(code)) return 'This account has been switched off.';
  return 'Couldn’t reach the save server. Check the connection and try again.';
}

/** names: 3-16 letters, numbers or _ ; one account per name whatever its capitals */
export function checkName(n: string): string | null {
  if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) return 'Names are 3 to 16 letters, numbers or _.';
  return null;
}
const emailOf = (n: string) => `${n.toLowerCase()}@saltwater.eplnewshub.com`;

async function post(url: string, body: unknown, form = false) {
  const r = await within(
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: form ? new URLSearchParams(body as Record<string, string>).toString() : JSON.stringify(body),
    }),
    12000,
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.error?.message ?? `HTTP ${r.status}`);
  return j;
}

async function token(): Promise<string> {
  if (!session) throw new Error('signed out');
  if (idToken && Date.now() < idUntil) return idToken;
  const j = await post(`https://securetoken.googleapis.com/v1/token?key=${KEY}`, { grant_type: 'refresh_token', refresh_token: session.refresh }, true);
  idToken = j.id_token;
  idUntil = Date.now() + (+j.expires_in - 120) * 1000;
  if (j.refresh_token && j.refresh_token !== session.refresh) {
    session.refresh = j.refresh_token;
    keep();
  }
  return idToken;
}

/** the account's save: null when it has none yet */
async function pull(): Promise<{ data: Record<string, string>; at: number } | null> {
  const r = await within(fetch(DOC + session!.uid, { headers: { Authorization: `Bearer ${await token()}` } }), 10000);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const j = await r.json();
  const f = j.fields ?? {};
  return { data: JSON.parse(f.data?.stringValue ?? '{}'), at: Date.parse(f.at?.timestampValue ?? '') || 0 };
}

async function push(keepalive = false): Promise<boolean> {
  if (!session || frozen) return false;
  account.beforeSnapshot?.();
  const s = JSON.stringify(snapshot());
  const h = hash(s);
  if (h === session.hash) return true;
  const at = Date.now();
  const body = JSON.stringify({ fields: { data: { stringValue: s }, name: { stringValue: session.name }, at: { timestampValue: new Date(at).toISOString() } } });
  account.status = 'saving';
  account.onStatus?.();
  try {
    const r = await within(fetch(DOC + session.uid, { method: 'PATCH', keepalive: keepalive && body.length < 60000, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body }), 12000);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    if (session) {
      session.hash = h;
      session.at = at;
      keep();
    }
    account.status = 'saved';
    account.onStatus?.();
    return true;
  } catch {
    account.status = 'offline';
    account.onStatus?.();
    return false;
  }
}

/**
 * Before the game reads its saves: bring the account's progress down if it is newer than this computer's (another
 * computer has saved since), or send this computer's up if it has played on since the last sync. At most a few
 * seconds; without a connection the game starts from what this computer has.
 */
export async function syncAtStart(): Promise<void> {
  if (!session) return;
  try {
    const cloud = await within(pull(), 9000);
    const local = hash(JSON.stringify(snapshot()));
    const playedHere = local !== session.hash;
    if (cloud && (!playedHere || cloud.at > (session.at ?? 0))) {
      apply(cloud.data);
      session.hash = hash(JSON.stringify(snapshot()));
      session.at = cloud.at;
      keep();
    } else if (playedHere || !cloud) void push();
    account.status = 'saved';
  } catch (e) {
    console.warn('Saltwater: the account save could not be reached', e);
    account.status = 'offline';
  }
}

let timer = 0;
/** while signed in: up once a minute (when something changed), and as the tab goes */
export function startSync() {
  if (timer) return;
  timer = setInterval(() => void push(), 60000) as unknown as number;
  const bye = () => void push(true);
  addEventListener('pagehide', bye);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && bye());
}
export const saveToCloud = () => push();

/**
 * Sign in (or make the account). Returns 'reload' when the account brought progress with it (the game starts again
 * from it), 'kept' when this game's progress went up into it.
 */
export async function signIn(name: string, password: string, create: boolean): Promise<'reload' | 'kept'> {
  const bad = checkName(name);
  if (bad) throw new Error(bad);
  if (create && password.length < 6) throw new Error('The password needs at least 6 characters.');
  let j;
  try {
    j = await post(`${AUTH}${create ? 'signUp' : 'signInWithPassword'}?key=${KEY}`, { email: emailOf(name), password, returnSecureToken: true });
  } catch (e) {
    throw new Error(why(String((e as Error).message)));
  }
  session = { uid: j.localId, name, refresh: j.refreshToken };
  idToken = j.idToken;
  idUntil = Date.now() + (+j.expiresIn - 120) * 1000;
  keep();
  let cloud = null;
  try {
    cloud = create ? null : await pull();
  } catch {
    /* the save comes down next time; this game's progress goes up meanwhile */
  }
  startSync();
  if (cloud && Object.keys(cloud.data).length) {
    // keep what this computer had, in case it mattered
    try {
      localStorage.setItem('saltwater.before-sign-in', JSON.stringify(snapshot()));
    } catch {
      /* full */
    }
    // (put in place as the page starts again, before the game reads a thing: this game can't overwrite it on the way out)
    reloadInto(cloud.data, cloud.at);
    return 'reload';
  }
  await push();
  return 'kept';
}

/** sign out: the progress goes up a last time, then leaves this computer (the next player starts fresh) */
export async function signOut() {
  await push();
  clearInterval(timer);
  timer = 0;
  session = null;
  idToken = '';
  keep();
  reloadInto({}, 0);
}

function reloadInto(data: Record<string, string>, at: number) {
  frozen = true;
  try {
    sessionStorage.setItem('saltwater.incoming', JSON.stringify({ data, at }));
  } catch {
    apply(data);
  }
}
// a save brought down (or emptied by signing out) just before this page loaded
try {
  const inc = sessionStorage.getItem('saltwater.incoming');
  if (inc) {
    sessionStorage.removeItem('saltwater.incoming');
    const { data, at } = JSON.parse(inc);
    apply(data);
    if (session) {
      session.hash = hash(JSON.stringify(snapshot()));
      session.at = at;
      keep();
    }
  }
} catch {
  /* no session storage */
}

if (session) startSync();
