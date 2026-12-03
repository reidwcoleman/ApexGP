// Wobble Mania with a big party: a host and many guests (each its own browser profile), over the real
// broker, through a show's rounds. Checks every guest gets in and through each round, that all the browsers
// agree on where the beans are and who's still in, and that friends who drop out come back: one guest's
// lines are cut mid-round (it should get back in by itself, bean and all), another's tab is reloaded
// (it should come back as the same bean, in the same round).
//   node tools/wobblecrowd.mjs [--port 5197] [--guests 11] [--rounds hopscotch,jumpclub] [--secs 50] [--cb 1]
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const port = opt('port', '5197');
const N = Number(opt('guests', 11));
const rounds = opt('rounds', 'hopscotch,jumpclub');
const secs = Number(opt('secs', 50));
const CB = opt('cb', '1') === '1';
const base = `http://localhost:${port}/marbles.html`;
const CROS = 'Mozilla/5.0 (X11; CrOS x86_64 16093.68.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36';
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(0).padStart(4)}s]`, ...a);
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errs = [];
const notes = [];
const page = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 480, height: 270 }, ...(CB ? { userAgent: CROS } : {}) });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(`${name}: ${e.message.slice(0, 140)}`));
  p.on('console', (m) => {
    const t = m.text();
    if (process.env.ALL || /\[party\]|\[link\]/.test(t)) notes.push(`${name}: ${t.slice(0, 110)} @${((Date.now() - t0) / 1000).toFixed(0)}s`);
    if (m.type() === 'error' && !/Failed to load|WebSocket|ERR_|404/.test(t)) errs.push(`${name}: ${t.slice(0, 140)}`);
  });
  return p;
};
const snap = () => {
  const g = window.__marbles;
  const me = g.racers.find((r) => r.local && r.c.player);
  return {
    state: g.state, key: g.showNo * 100 + g.roundIdx, id: g.course?.id, inParty: !!(g.host || g.guest),
    alive: g.racers.filter((r) => !r.out).length,
    me: me ? { id: me.c.id, out: me.out, fin: me.fin, s: me.s } : null,
    pos: Object.fromEntries(g.racers.filter((r) => !r.out && !r.fin).map((r) => [r.c.id, [r.m.pos.x, r.m.pos.z]])),
    note: document.querySelector('.mm-note:not(.mm-hide)')?.textContent ?? '',
  };
};

const host = await page('host');
await host.goto(`${base}?lineup=${rounds}&auto=1&settle=100&gfx=low`);
await host.waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
await host.evaluate(() => window.__marbles.hostParty());
await host.waitForFunction(() => window.__marbles.host?.code && window.__marbles.host.peer.open, null, { timeout: 30000 });
const code = await host.evaluate(() => window.__marbles.host.code);
log('party', code);
const guests = [];
for (let k = 0; k < N; k++) {
  const p = await page('g' + (k + 1));
  await p.goto(`${base}?join=${code}&auto=1&settle=100&gfx=low`);
  guests.push(p);
}
await Promise.all(guests.map((p) => p.waitForFunction(() => window.__ready === true, null, { timeout: 180000 })));
try {
  await host.waitForFunction((n) => window.__marbles.members.length === n, N + 1, { timeout: 90000 });
} catch {
  log('only', await host.evaluate(() => window.__marbles.members.length), 'of', N + 1, 'joined');
}
log('in the party:', await host.evaluate(() => window.__marbles.members.length));
await host.waitForTimeout(1500);
await host.evaluate(() => [...document.querySelectorAll('button')].find((b) => /start/i.test(b.textContent))?.click());

const all = [host, ...guests];
const fails = [];
const roundList = rounds.split(',');
for (let ri = 0; ri < roundList.length; ri++) {
  try {
    await host.waitForFunction(() => window.__marbles.state === 'play', null, { timeout: 120000 });
  } catch {
    fails.push(`round ${ri + 1}: the host never started`);
    break;
  }
  const hk = await host.evaluate(snap);
  // every guest still in the show is in the same round, playing
  await host.waitForTimeout(4000);
  const ss = await Promise.all(all.map((p) => p.evaluate(snap).catch(() => null)));
  const lagging = ss.map((s, k) => [k, s]).filter(([k, s]) => k > 0 && s?.me && !s.me.out && (s.key !== hk.key || !['countdown', 'play'].includes(s.state)));
  log(`round ${ri + 1} (${hk.id}): host playing, ${ss.filter((s) => s?.key === hk.key && s.state === 'play').length}/${all.length} browsers playing it`);
  if (lagging.length) fails.push(`round ${ri + 1}: not playing it: ${lagging.map(([k, s]) => `g${k} ${s?.state} ${s?.key}`).join(', ')}`);

  // mid-round in the first round: one guest's lines cut, another's tab reloaded
  let cut = -1, reload = -1;
  if (ri === 0 && N >= 3) {
    cut = 2;
    reload = 3;
    const cutId = await guests[cut - 1].evaluate(() => { const g = window.__marbles.guest; const id = window.__marbles.racers.find((r) => r.local && r.c.player)?.c.id; g.ctl.close(); g.gm.close(); return id; });
    const reloadId = await guests[reload - 1].evaluate(() => window.__marbles.racers.find((r) => r.local && r.c.player)?.c.id);
    log(`cut g${cut}'s lines (bean ${cutId}); reloading g${reload} (bean ${reloadId})`);
    await guests[reload - 1].reload();
    await guests[reload - 1].waitForFunction(() => window.__ready === true, null, { timeout: 120000 });
    const back = async (p, id, label) => {
      try {
        await p.waitForFunction((id) => { const g = window.__marbles; const me = g.racers.find((r) => r.local && r.c.player); return g.guest && me && me.c.id === id && ['countdown', 'play', 'over', 'results'].includes(g.state); }, id, { timeout: 45000 });
        log(`${label} back in as bean ${id}`);
      } catch {
        const s = await p.evaluate(snap).catch(() => null);
        fails.push(`${label} didn't get back in: ${JSON.stringify(s && { state: s.state, me: s.me, inParty: s.inParty, note: s.note })}`);
      }
    };
    await Promise.all([back(guests[cut - 1], cutId, `g${cut} (cut)`), back(guests[reload - 1], reloadId, `g${reload} (reloaded)`)]);
    const hostSees = await host.evaluate((ids) => ids.map((id) => { const r = window.__marbles.racers.find((x) => x.c.id === id); return r ? { id, out: r.out, owner: r.c.owner } : null; }), [cutId, reloadId]);
    log('host has those beans as', JSON.stringify(hostSees));
  }

  // agreement while it plays
  const end = Date.now() + secs * 1000;
  // (a gap counts when it's there two samples running: a bean put back on the course between one browser's
  // snapshot and the next is a moment's difference, not a disagreement)
  let worst = 0, aliveOff = 0, samples = 0, worstAt = '', blips = 0;
  let wide = new Set();
  while (Date.now() < end) {
    await host.waitForTimeout(3000);
    const s = await Promise.all(all.map((p) => p.evaluate(snap).catch(() => null)));
    if (s[0].state !== 'play') break;
    samples++;
    const nowWide = new Set();
    for (let k = 1; k < s.length; k++) {
      const g = s[k];
      if (!g || g.key !== s[0].key || g.state !== 'play') continue;
      for (const id in s[0].pos) {
        if (!g.pos[id]) continue;
        const d = Math.hypot(s[0].pos[id][0] - g.pos[id][0], s[0].pos[id][1] - g.pos[id][1]);
        if (d > 6) {
          nowWide.add(k + ':' + id);
          if (!wide.has(k + ':' + id)) {
            blips++;
            continue;
          }
        }
        if (d > worst) {
          worst = d;
          worstAt = `g${k} sees bean ${id}${g.me?.id === +id ? ' (its own)' : ''} ${d.toFixed(1)} m from where the host has it, ${((Date.now() - t0) / 1000).toFixed(0)}s`;
        }
      }
      aliveOff = Math.max(aliveOff, Math.abs(g.alive - s[0].alive));
    }
    wide = nowWide;
  }
  log(`round ${ri + 1}: ${samples} samples, worst bean gap ${worst.toFixed(1)} m (${worstAt || '-'}; ${blips} one-sample blips), alive counts off by up to ${aliveOff}`);
  if (worst > 6) fails.push(`round ${ri + 1}: beans ${worst.toFixed(1)} m apart between browsers`);
  if (aliveOff > 2) fails.push(`round ${ri + 1}: alive counts off by ${aliveOff}`);
  // on to the next round: the host ends this one when it's done (or the clock runs out)
  if (ri < roundList.length - 1) {
    try {
      await host.waitForFunction((k) => window.__marbles.showNo * 100 + window.__marbles.roundIdx !== k, hk.key, { timeout: 400000 });
    } catch {
      fails.push(`round ${ri + 1} never ended`);
      break;
    }
  }
}
const inParty = await Promise.all(guests.map((p) => p.evaluate(() => !!window.__marbles.guest).catch(() => false)));
const gone = inParty.map((v, k) => (v ? null : `g${k + 1}`)).filter(Boolean);
if (gone.length) fails.push(`out of the party by the end: ${gone.join(', ')}`);
const relayed = new Set(notes.filter((n) => /through the room server/.test(n)).map((n) => n.split(':')[0]));
log(`${relayed.size} browsers used the room server; party notes:`, notes.filter((n) => /\[party\]/.test(n)).slice(0, 12).join(' | ') || 'none');
if (process.env.NOTES) for (const n of notes.filter((n) => n.startsWith(process.env.NOTES + ':'))) console.log('   ', n);
await browser.close();
const e = [...new Set(errs)];
if (e.length) fails.push(`errors: ${e.slice(0, 5).join(' | ')}`);
console.log(fails.length ? 'FAIL\n  ' + fails.join('\n  ') : 'PASS');
process.exit(fails.length ? 1 : 0);
