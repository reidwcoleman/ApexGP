import './core/perf';
/**
 * The page's entry: waits for the game picker (index.html) to choose the racing game, then loads
 * it. Saltwater and Wobble Mania are separate pages, so picking one never fetches this game's bundle.
 */
declare global {
  interface Window {
    __apexPick?: Promise<void>;
  }
}
// (a deploy replaces every hashed chunk: a page the browser cached from before it — GitHub Pages lets it
// keep index.html for 10 minutes — asks for files that are gone, and the game stops on a blank screen.
// Load the page again, fresh, once a minute at most: the new index.html names the new chunks)
const reloadFresh = (): boolean => {
  try {
    const last = Number(sessionStorage.getItem('apexgp.chunkReload') || 0);
    if (Date.now() - last < 60000) return false;
    sessionStorage.setItem('apexgp.chunkReload', String(Date.now()));
  } catch {
    /* no storage: still try once */
  }
  const u = new URL(location.href);
  u.searchParams.set('fresh', String(Date.now()));
  location.replace(u.toString());
  return true;
};
window.addEventListener('vite:preloadError', (e) => {
  if (reloadFresh()) e.preventDefault();
});
await window.__apexPick;
// (Chromebook mode: the note in the corner, with its off switch; the settings are Menu.ts's)
void import('./core/chromebook.ts').then((m) => m.chromebookBadge('Apex GP'));
try {
  await import('./main.ts');
} catch (e) {
  if (!reloadFresh()) throw e;
}
export {};
