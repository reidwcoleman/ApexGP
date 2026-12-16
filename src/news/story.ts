/** one of our own stories (stories/*.html): the opening ad for someone who came straight to it, not from the front page */
import { showOpening } from './opening';

let here = false;
try {
  here = new URL(document.referrer).origin === location.origin;
} catch {
  /* no referrer */
}
if (!here) showOpening(document, '../');
