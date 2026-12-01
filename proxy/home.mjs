// The relay, run from a computer at home for free: this starts server.js on this machine, opens a free
// Cloudflare "quick tunnel" to it, and tells the browser page where the tunnel is.
//
// A quick tunnel needs no account, but its address is random and changes every time the tunnel restarts.
// So the current address is written into a small GitHub gist (RELAY_GIST), and public/web reads that gist
// when it starts (config.js: `pointer`). Nothing else is ever written there.
//
// Run by launchd (com.apexgp.webrelay, see README.md), which restarts it if it dies and at login.
import { spawn, execFile } from 'node:child_process';
import { Resolver } from 'node:dns/promises';
import https from 'node:https';

process.env.HOST ||= '127.0.0.1';
process.env.PORT ||= '5199';
const PORT = process.env.PORT;
const GIST = process.env.RELAY_GIST || '';
const CLOUDFLARED = process.env.CLOUDFLARED || '/opt/homebrew/bin/cloudflared';
const GH = process.env.GH || 'gh';

const log = (...a) => console.log(new Date().toISOString(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await import('./server.js');

/** Tell the page where the tunnel is (or, with '', that there is none right now). */
let published = null;
const publish = (url) => new Promise((done) => {
  if (!GIST || url === published) return done();
  const body = JSON.stringify({ relay: url ? url.replace(/^https:/, 'wss:') + '/wisp/' : '', at: new Date().toISOString() });
  execFile(GH, ['api', '-X', 'PATCH', `gists/${GIST}`, '-f', `files[relay.json][content]=${body}`, '--silent'], { timeout: 30000 }, (err, _out, errText) => {
    if (err) log('could not publish the address:', String(errText || err.message).trim().slice(0, 200));
    else { published = url; log('published', url || '(offline)'); }
    done();
  });
});

/**
 * Is the relay answering through the tunnel, from the outside?
 * The name is looked up at a public resolver, not this machine's: a new tunnel's name does not exist for
 * its first seconds, and asking the system for it that early makes the system remember "no such name"
 * for many minutes, which would have this check failing on a tunnel that works for everyone else.
 */
const resolver = new Resolver();
resolver.setServers(['1.1.1.1', '8.8.8.8']);
const reachable = async (url) => {
  try {
    const host = new URL(url).hostname;
    const [ip] = await resolver.resolve4(host);
    return await new Promise((done) => {
      const req = https.get({ host: ip, servername: host, path: '/', headers: { Host: host }, timeout: 10000 }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (d) => { body += d; });
        res.on('end', () => { try { done(res.statusCode === 200 && JSON.parse(body).ok === true); } catch { done(false); } });
      });
      req.on('error', () => done(false));
      req.on('timeout', () => { req.destroy(); done(false); });
    });
  } catch { return false; }
};

let child = null, stopping = false;
const stop = async () => {
  if (stopping) return;
  stopping = true;
  if (child) child.kill('SIGTERM');
  await publish('');
  process.exit(0);
};
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

for (let wait = 5000; !stopping; ) {
  const started = Date.now();
  let url = '';
  child = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${PORT}`], { stdio: ['ignore', 'ignore', 'pipe'] });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (text) => {
    const m = !url && text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m) { url = m[0]; log('tunnel is', url); }
  });
  const gone = new Promise((r) => child.once('exit', (code) => { log('tunnel exited', code); r(); }));

  // watch it: publish once it answers from outside, and replace it if it stops answering for a few minutes
  (async (me) => {
    let misses = 0, up = false;
    while (child === me && me.exitCode == null && !stopping) {
      await sleep(up ? 60000 : 4000);
      if (!url || child !== me || me.exitCode != null) continue;
      if (await reachable(url)) { misses = 0; if (!up) { up = true; await publish(url); } }
      else if (++misses >= (up ? 4 : 30)) { log('tunnel stopped answering, replacing it'); me.kill('SIGTERM'); }
    }
  })(child);

  await gone;
  if (stopping) break;
  await publish('');
  // a tunnel that lived a while gets replaced at once; one that died young waits longer each time
  wait = Date.now() - started > 10 * 60e3 ? 5000 : Math.min(wait * 2, 5 * 60e3);
  log(`new tunnel in ${Math.round(wait / 1000)}s`);
  await sleep(wait);
}
