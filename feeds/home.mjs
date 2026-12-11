// The feed server, run from a computer at home: this starts server.js on this machine, keeps two free
// Cloudflare "quick tunnels" open to it, and tells the Sports Hub Live page where they are.
//
// A quick tunnel needs no account, but its address is random and changes every time the tunnel restarts,
// and a tunnel can drop. So there are two, on different connection types (if one dies the page uses the
// other while it is replaced), and their current addresses are written into a small GitHub gist
// (FEEDS_GIST, file feeds.json), which public/live reads (config.js: `list`). Nothing else is ever written there.
//
// Run by launchd (com.sportshub.feeds, see README.md), which restarts it if it dies and at login.
import { spawn, execFile } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import https from 'node:https';

process.env.HOST ||= '127.0.0.1';
process.env.PORT ||= '5199';
const PORT = process.env.PORT;
const GIST = process.env.FEEDS_GIST || '';
const CLOUDFLARED = process.env.CLOUDFLARED || '/opt/homebrew/bin/cloudflared';
const GH = process.env.GH || 'gh';
const TUNNELS = [
  { name: 'a', args: [] },                         // QUIC (UDP), cloudflared's default
  { name: 'b', args: ['--protocol', 'http2'] },    // TCP: a different road out of the house
];

const log = (...a) => console.log(new Date().toISOString(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await import('./server.js');

// ---- telling the page where the tunnels are ----
const up = new Map();   // tunnel name -> https address, for the tunnels answering right now
let published = null, publishing = Promise.resolve(), publishT = null;
const publishNow = () => (publishing = publishing.then(() => new Promise((done) => {
  const feeds = TUNNELS.map((t) => up.get(t.name)).filter(Boolean).map((u) => u.replace(/^https:/, 'wss:') + '/feed/');
  const key = feeds.join(' ');
  if (!GIST || key === published) return done();
  const body = JSON.stringify({ feeds, at: new Date().toISOString() });
  execFile(GH, ['api', '-X', 'PATCH', `gists/${GIST}`, '-f', `files[feeds.json][content]=${body}`, '--silent'], { timeout: 30000 }, (err, _out, errText) => {
    if (err) { log('could not publish the addresses:', String(errText || err.message).trim().slice(0, 200)); setTimeout(publishNow, 60000); }
    else { published = key; log('published', feeds.length ? feeds.join(', ') : '(offline)'); }
    done();
  });
})));
/** Publish soon: a moment's wait, so two tunnels coming up together make one update, and never more than
 * once a minute (a tunnel flickering up and down used to rewrite the gist every few seconds, ~1,500 times a
 * day, until GitHub's rate limit refused every write, a real change of address included). */
const GAP = 60000;
let lastPublish = 0;
const publish = () => {
  clearTimeout(publishT);
  publishT = setTimeout(() => { lastPublish = Date.now(); publishNow(); }, Math.max(1500, lastPublish + GAP - Date.now()));
};

// ---- is a tunnel answering, from the outside? ----
// Names are looked up at public resolvers, not this machine's: a new tunnel's name does not exist for its
// first seconds, and asking the system for it that early makes the system remember "no such name" for
// many minutes, which would have this check failing on a tunnel that works for everyone else.
const resolver = new Resolver({ timeout: 4000, tries: 2 });
resolver.setServers(['1.1.1.1', '8.8.8.8']);
const get = (host, ip) => new Promise((done) => {
  const req = https.get({ host: ip, servername: host, path: '/', headers: { Host: host }, timeout: 10000 }, (res) => {
    let body = '';
    res.setEncoding('utf8');
    res.on('data', (d) => { body += d; });
    res.on('end', () => { try { done(res.statusCode === 200 && JSON.parse(body).ok === true); } catch { done(false); } });
  });
  req.on('error', () => done(false));
  req.on('timeout', () => { req.destroy(); done(false); });
});
/** 'up', 'down', or 'unknown' when this machine has no internet at all (which says nothing about the tunnel). */
const probe = async (url) => {
  const host = new URL(url).hostname;
  let ip;
  try { [ip] = await resolver.resolve4(host); } catch {
    try { await resolver.resolve4('one.one.one.one'); return 'down'; } catch { return 'unknown'; }
  }
  return (await get(host, ip)) ? 'up' : 'down';
};

// ---- one tunnel, kept alive ----
let stopping = false;
const children = new Set();
const run = async (t) => {
  for (let wait = 5000; !stopping; ) {
    const started = Date.now();
    let url = '';
    const child = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', ...t.args, '--url', `http://127.0.0.1:${PORT}`], { stdio: ['ignore', 'ignore', 'pipe'] });
    children.add(child);
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (text) => {
      const m = !url && text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
      if (m) { url = m[0]; log(`tunnel ${t.name} is`, url); }
    });
    const gone = new Promise((r) => child.once('exit', (code) => { children.delete(child); log(`tunnel ${t.name} exited`, code); r(); }));

    // Watch it. It is offered to the page only while it answers; a short outage just takes it off the list
    // (cloudflared reconnects by itself and keeps its address), a long one gets it replaced.
    (async () => {
      let misses = 0, ever = false, hits = 0, killing = false;
      while (child.exitCode == null && !stopping) {
        await sleep(up.has(t.name) ? 45000 : 4000);
        if (!url || child.exitCode != null) continue;
        const state = await probe(url);
        if (state === 'unknown') continue;
        // (offered only once it has answered twice running: a flickering tunnel stays off the list)
        if (state === 'up') { misses = 0; ever = true; hits++; if (hits >= 2 && up.get(t.name) !== url) { up.set(t.name, url); publish(); } continue; }
        hits = 0;
        misses++;
        if (up.has(t.name) && misses >= 2) { up.delete(t.name); publish(); log(`tunnel ${t.name} is not answering`); }
        if (misses >= (ever ? 8 : 40) && !killing) {
          // (cloudflared can hang in its shutdown and ignore SIGTERM for days: then it is killed outright)
          killing = true;
          log(`tunnel ${t.name} stayed down, replacing it`);
          child.kill('SIGTERM');
          setTimeout(() => { if (child.exitCode == null && child.signalCode == null) { log(`tunnel ${t.name} ignored SIGTERM, killing it`); child.kill('SIGKILL'); } }, 20000);
        }
      }
    })();

    await gone;
    if (up.delete(t.name)) publish();
    if (stopping) break;
    // a tunnel that lived a while gets replaced at once; one that died young waits longer each time
    wait = Date.now() - started > 10 * 60e3 ? 5000 : Math.min(wait * 2, 5 * 60e3);
    log(`tunnel ${t.name}: a new one in ${Math.round(wait / 1000)}s`);
    await sleep(wait);
  }
};

const stop = async () => {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill('SIGTERM');
  up.clear();
  clearTimeout(publishT);
  await publishNow();
  // (any tunnel still hanging in its shutdown would outlive this process)
  for (const c of children) if (c.exitCode == null) c.kill('SIGKILL');
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

run(TUNNELS[0]);
await sleep(8000);   // (the second a little later: two brand-new tunnels at the same instant can be refused)
run(TUNNELS[1]);
