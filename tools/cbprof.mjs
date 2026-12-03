// Chromebook-mode profiler: every game in a real playing state, the processor slowed (default 4x, a
// Chromebook-class CPU), as a Chromebook (CrOS user agent) or not. Reports frames per second, draw calls
// per frame, the canvas size, and where the main thread's time goes (CPU profile, self time).
//   node tools/cbprof.mjs [games=all] [--cb 1|0] [--rate 4] [--top 12] [--port 5190] [--wait 30]
// games: apex,boost,lastframe,saltwater,marbles,mogul,tracksmith,bluebird,farafield (comma list)
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from './chrome.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf('--' + k);
  return i >= 0 ? args[i + 1] : d;
};
const PORT = opt('port', '5190');
const CB = opt('cb', '1') === '1';
const RATE = Number(opt('rate', 4));
const TOP = Number(opt('top', 12));
const WAIT = Number(opt('wait', 30)) * 1000;
// --callers fn: who calls that function (the three frames above it), by share of its samples
const CALLERS = opt('callers', null);
// --q 'round=beancup': replaces the matching query keys of the test URL (one game)
const Q = opt('q', '');
const PAGES = {
  apex: 'play.html?track=monza&demo=race&cam=chase&skip=30&weather=clear&time=afternoon',
  boost: 'boost.html?auto=1&size=3',
  lastframe: 'lastframe.html?dev',
  saltwater: 'saltwater.html',
  marbles: 'marbles.html?round=0&auto=1&go=1',
  mogul: 'mogul.html',
  tracksmith: 'tracksmith.html',
  bluebird: 'bluebird.html',
  farafield: 'farafield.html',
};
// (games whose test URL lands on a menu: what starts play, run once the page has loaded)
const GO = {
  lastframe: "document.querySelector('#m-solo')?.click(); setTimeout(() => document.querySelector('#s-go')?.click(), 800)",
  mogul: "(() => { const i = document.querySelector('input[placeholder*=company]'); if (i) { i.value = 'Test Co'; i.dispatchEvent(new Event('input', { bubbles: true })); } [...document.querySelectorAll('button')].find((b) => /open for business/i.test(b.textContent))?.click(); })()",
  farafield: "[...document.querySelectorAll('button')].find((b) => /^\\s*Classic/i.test(b.textContent))?.click()",
};
const list = (args[0] && !args[0].startsWith('--') ? args[0] : Object.keys(PAGES).join(',')).split(',');
const CROS = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: [ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
for (const g of list) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1.5, userAgent: CB ? CROS : MAC });
  // (every draw call counted, per frame)
  await ctx.addInitScript(() => {
    window.__draws = 0;
    // (the frame's own work: every animation-frame callback timed, so other processes slowing the machine
    // show up less than in the frame rate)
    window.__cbT = 0;
    window.__cbN = 0;
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => raf((t) => { const a = performance.now(); try { f(t); } finally { window.__cbT += performance.now() - a; } });
    for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
      for (const m of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) {
        const f = C.prototype[m];
        if (f) C.prototype[m] = function (...a) { window.__draws++; return f.apply(this, a); };
      }
    }
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 100)));
  let path = PAGES[g];
  if (Q) {
    const [file, qs] = path.split('?');
    const u = new URLSearchParams(qs);
    for (const [k, v] of new URLSearchParams(Q)) u.set(k, v);
    path = file + '?' + u;
  }
  await p.goto(`http://localhost:${PORT}/${path}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  // load at full speed, then slow the processor for the measurement
  await p.waitForTimeout(WAIT);
  // (a game that says when it's ready: measured only once it is, and a few seconds into play)
  await p.waitForFunction(() => window.__ready !== false, null, { timeout: 180000 }).catch(() => {});
  await p.waitForTimeout(5000);
  if (GO[g]) {
    await p.evaluate(GO[g]);
    await p.waitForTimeout(15000);
  }
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await p.waitForTimeout(3000);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 500 });
  await cdp.send('Profiler.start');
  const measure = () => p.evaluate(async () => {
    const t0 = performance.now();
    const d0 = window.__draws;
    const c0 = window.__cbT;
    let n = 0;
    await new Promise((res) => {
      const f = () => {
        n++;
        if (performance.now() - t0 < 6000) requestAnimationFrame(f);
        else res();
      };
      requestAnimationFrame(f);
    });
    const s = (performance.now() - t0) / 1000;
    const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    return { fps: +(n / s).toFixed(1), ms: +((window.__cbT - c0) / Math.max(1, n)).toFixed(1), draws: Math.round((window.__draws - d0) / Math.max(1, n)), px: cv ? `${cv.width}x${cv.height}` : '-', url: location.pathname + location.search };
  });
  // (a page that reloads itself once, say for fresh chunks: measured again after it settles)
  await cdp.send('Performance.enable');
  const met = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
  const pm0 = await met();
  let m;
  try { m = await measure(); } catch { await p.waitForTimeout(15000); m = await measure(); }
  const pm1 = await met();
  const per = (k) => (((pm1[k] - pm0[k]) * 1000) / Math.max(1, m.fps * 6)).toFixed(1);
  const extra = `layout ${per('LayoutDuration')} ms, style ${per('RecalcStyleDuration')} ms, script ${per('ScriptDuration')} ms, all tasks ${per('TaskDuration')} ms a frame`;
  const { profile } = await cdp.send('Profiler.stop');
  // self time per function
  const total = profile.samples.length;
  const byId = new Map(profile.nodes.map((nd) => [nd.id, nd]));
  const count = new Map();
  for (const id of profile.samples) {
    const nd = byId.get(id);
    const cf = nd.callFrame;
    const k = `${cf.functionName || '(anon)'} ${cf.url.replace(/^.*\//, '').replace(/\?.*$/, '')}:${cf.lineNumber + 1}`;
    count.set(k, (count.get(k) || 0) + 1);
  }
  const top = [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, TOP);
  console.log(`\n=== ${g} (${CB ? 'chromebook' : 'normal'}, cpu x${RATE}): ${m.fps} fps, ${m.ms} ms of frame code/frame (50 fps needs < 20), ${m.draws} draws/frame, canvas ${m.px} ${m.url}${errs.length ? ', errors: ' + errs.slice(0, 2).join(' | ') : ''}`);
  console.log('  ' + extra);
  for (const [k, c] of top) console.log(`  ${((c / total) * 100).toFixed(1).padStart(5)}%  ${k}`);
  // (--files 1: the same time by source file, the systems at a glance)
  if (opt('files', '0') === '1') {
    const byFile = new Map();
    for (const id of profile.samples) {
      const u = byId.get(id).callFrame.url.replace(/^.*\//, '').replace(/\?.*$/, '') || '(native)';
      byFile.set(u, (byFile.get(u) || 0) + 1);
    }
    console.log('  by file:');
    for (const [k, c] of [...byFile.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18)) console.log(`    ${((c / total) * 100).toFixed(1).padStart(5)}%  ${k}`);
  }
  if (CALLERS) {
    const parent = new Map();
    for (const nd of profile.nodes) for (const c of nd.children || []) parent.set(c, nd.id);
    const name = (id) => { const cf = byId.get(id).callFrame; return `${cf.functionName || '(anon)'}:${cf.lineNumber + 1}`; };
    const chains = new Map();
    let hits = 0;
    for (const id of profile.samples) {
      // the samples that are inside the function, at any depth
      let q = id, at = null;
      while (q !== undefined) { if (byId.get(q).callFrame.functionName === CALLERS) { at = q; break; } q = parent.get(q); }
      if (at === null) continue;
      hits++;
      const ch = [];
      let u = parent.get(at);
      while (u !== undefined && ch.length < 4) { ch.push(name(u)); u = parent.get(u); }
      const k = ch.join(' < ');
      chains.set(k, (chains.get(k) || 0) + 1);
    }
    console.log(`  callers of ${CALLERS} (${((hits / total) * 100).toFixed(1)}% of all samples, inclusive):`);
    for (const [k, c] of [...chains.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log(`    ${((c / hits) * 100).toFixed(0).padStart(3)}%  ${k}`);
  }
  await ctx.close();
}
await browser.close();
