/**
 * Invite links for the online games. The games only run inside the front page's about:blank tab, so a
 * friend's link opens the front page (eplnewshub.com/?go=...), not the game: the front page keeps the
 * encoded destination, and the friend's next press of 3 opens the about:blank tab straight into the
 * room. The link names no game.
 */
export function inviteLink(query: Record<string, string>): string {
  const page = location.pathname.replace(/^.*\//, '') || 'play.html';
  const target = `${page}?${new URLSearchParams(query)}`;
  // (the desktop app has no web address of its own: its invites point at the site)
  const base = location.protocol === 'app:' ? 'https://eplnewshub.com/' : new URL('./', location.href).href;
  const enc = btoa(unescape(encodeURIComponent(target))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${base}?go=${enc}`;
}
