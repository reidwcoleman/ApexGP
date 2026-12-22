import { chromebook } from '../core/chromebook';
/**
 * Two ways of drawing, settled once as the page loads. The full one is a chain of passes over a picture kept in high range; the lean one, for Chromebooks and anything as slow,
 * draws every surface once, straight onto the screen, with shaders of its own (`lfs` in `mat`): one or two pictures a surface, light worked out at the corners where that will do,
 * the lens at the end of each. Same places, same cars, same physics. ?lean=1 / ?lean=0 asks for one or the other.
 */
const Q = new URLSearchParams(location.search), kept = (): { q?: string } => { try { return JSON.parse(localStorage.getItem('passo.v1') ?? '{}'); } catch { return {}; } };
const slowBefore = () => { try { return localStorage.getItem('passo.slow') === '1'; } catch { return false; } };
/** what 'Automatic' means on this machine */
export const auto = (): 'low' | 'medium' | 'high' => chromebook() || (navigator.hardwareConcurrency ?? 8) <= 4 || slowBefore() ? 'low' : /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) ? 'medium' : 'high';
export const wanted = (q: string | undefined): string => !q || q === 'auto' ? auto() : q;
export const LEAN: boolean = Q.has('lean') ? Q.get('lean') !== '0' : wanted(Q.get('q') ?? kept().q) === 'low';
/** a machine that had to be let down to Low while playing starts there next time */
export const rememberSlow = () => { try { localStorage.setItem('passo.slow', '1'); } catch { /* private window */ } };
