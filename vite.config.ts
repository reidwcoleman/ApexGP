import { defineConfig } from 'vite';
import { resolve, dirname, relative } from 'node:path';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { biscaynePacks } from './tools/biscayne/packs.mjs';

/**
 * The generated-image cache's key (src/core/pixelCache.ts): a hash of what makes those images — the
 * painters (liveries, the fan atlas, the ground scans, the sight-line grid) with everything they
 * import, the avatars and ground textures they read, the three.js they draw with — not the build
 * time: a deploy that doesn't touch them no longer repaints everything (~2–4 s) for returning players.
 */
function pixelBuild(): string {
  const h = createHash('sha1');
  const seen = new Set<string>();
  const walk = (f: string) => {
    if (seen.has(f) || !fs.existsSync(f)) return;
    seen.add(f);
    const src = fs.readFileSync(f, 'utf8');
    h.update(relative(__dirname, f)).update(src);
    for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.[^'"]+)['"]|import\(\s*['"](\.[^'"]+)['"]\s*\)/g)) walk(resolve(dirname(f), m[1] ?? m[2]));
  };
  for (const e of ['src/car/Livery.ts', 'src/people/Crowd.ts', 'src/world/trackside/textures.ts', 'src/game/Sightlines.ts', 'play.html']) walk(resolve(__dirname, e));
  for (const d of ['public/models/rocketbox', 'public/textures'])
    for (const f of fs.readdirSync(resolve(__dirname, d)).sort()) h.update(f).update(fs.readFileSync(resolve(__dirname, d, f)));
  h.update(JSON.parse(fs.readFileSync(resolve(__dirname, 'node_modules/three/package.json'), 'utf8')).version);
  return h.digest('hex').slice(0, 10);
}

/** Sports Hub's own stories: every page in stories/ */
const ownStories = Object.fromEntries((fs.existsSync('stories') ? fs.readdirSync('stories') : []).filter((f) => f.endsWith('.html')).map((f) => [`story-${f.slice(0, -5)}`, `stories/${f}`]));

/** Kitefall's island, worked out here once instead of in every player's browser (src/kitefall/isle.ts): the file's name, or nothing if it can't be, and then the game does it itself */
function isle(): string {
  try { return execFileSync(process.execPath, [resolve(__dirname, 'tools/kitefall/bake.mjs')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim(); }
  catch (e) { console.warn('Kitefall: no ready-made island, ' + (e as Error).message); return ''; }
}

export default defineConfig(({ command }) => ({
  // relative asset URLs in the build so it works from any sub-path (GitHub Pages serves it at /ApexGP/)
  base: command === 'build' ? './' : '/',
  // keys the generated-image cache (src/core/pixelCache.ts): repainted once when what paints it changes
  define: { __BUILD__: JSON.stringify(command === 'build' ? pixelBuild() : 'dev'), __ISLE__: JSON.stringify(command === 'build' ? isle() : '') },
  server: { port: 5190, open: false },
  // Biscayne's hundreds of small files go into a dozen packs, in dist only (src/biscayne/packs.ts)
  plugins: [biscaynePacks()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 3000,
    rollupOptions: {
      // (a page that isn't there, one being taken out or not yet put in, is left out of the build
      // rather than failing every other game's deploy)
      input: Object.fromEntries(
        Object.entries({ play: 'play.html', yieldpoint: 'yieldpoint.html', windrow: 'windrow.html', hardcount: 'hardcount.html', backiron: 'backiron.html', muddysunday: 'muddysunday.html', passo: 'passo.html', biscayne: 'biscayne.html', trailbrake: 'trailbrake.html', discesa: 'discesa.html', main: 'index.html', saltwater: 'saltwater.html', marbles: 'marbles.html', boost: 'boost.html', mogul: 'mogul.html', tracksmith: 'tracksmith.html', kickplate: 'kickplate.html', lastbird: 'lastbird.html', flatline: 'flatline.html', bluebird: 'bluebird.html', farafield: 'farafield.html', deepcut: 'deepcut.html', splitline: 'splitline.html', kitefall: 'kitefall.html', sunny: 'sunny.html', ...ownStories })
          .map(([k, f]) => [k, resolve(__dirname, f)] as const)
          .filter(([, f]) => fs.existsSync(f)),
      ),
    },
  },
}));
