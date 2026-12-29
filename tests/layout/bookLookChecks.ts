// The book's one look, measured (spec docs/specs/creation-entry-format.md; rulings cef-1, cef-10, cef-11). Shared by
// cef10Screens.spec.ts (the screens cef-10 names) and bookLookEverywhere.spec.ts (every gallery section: retro of the
// creation entry format loop, finding 1, where a hand-picked list of screens missed two the spec named). A change here
// runs both specs (builder brief, A shared test helper).
import type { Locator } from '@playwright/test';

export type Scheme = 'light' | 'dark';

/** Every heading that reads the book sub-heading's look (bookFaces.css and the CSS readers CEF1 moved). A pick group's
 * title left this list with #2396: it is the shared section heading (creationStep.spec.ts checks it). */
export const SUBHEADS = [
  '.book-subhead',
  '.book-type .campaign-fields__legend',
  '.players-page__heading',
  '.find-card__head',
  '.waiting-card__title',
  '.place-page__heading',
  '.keeper-box__heading',
  '.stash__head',
].join(', ');

/** What breaks the book's look inside `scope`: each fault in words, so a failure names the element. */
export async function lookProblems(scope: Locator, scheme: Scheme, subheads: string) {
  return scope.evaluate(
    (root, { scheme, subheads }) => {
      const token = (el: Element, t: string) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${t})`;
        el.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return c;
      };
      const seen = (el: Element) => (el as HTMLElement).offsetParent !== null || getComputedStyle(el).position === 'fixed';
      const name = (el: Element) => `"${(el.textContent ?? '').trim().slice(0, 30)}" (${el.className})`;
      const faults: string[] = [];
      const heads = [...root.querySelectorAll(subheads)].filter(seen);
      for (const h of heads) {
        const s = getComputedStyle(h);
        const want = token(h.parentElement!, scheme === 'light' ? '--ink' : '--muted');
        if (s.fontWeight !== '700') faults.push(`${name(h)} weight ${s.fontWeight}`);
        // The stock table's item name is a quiet button, not a heading: it reads the colour only (CEF1's note).
        if (s.color !== want) faults.push(`${name(h)} colour ${s.color}, not ${want}`);
      }
      const labels = [...root.querySelectorAll('.book-line > .book-label')].filter(seen);
      for (const l of labels) {
        const want = token(l.parentElement!, '--book-label');
        if (getComputedStyle(l).color !== want) faults.push(`${name(l)} label colour ${getComputedStyle(l).color}, not ${want}`);
      }
      const lines = [...root.querySelectorAll('.book-line')].filter(seen);
      let pairs = 0;
      for (const line of lines) {
        const next = line.nextElementSibling;
        if (!next || !next.classList.contains('book-line') || next.classList.contains('book-line--sub') || !seen(next)) continue;
        // Two lines side by side (an item's Cost and Weight) are a row, not a pair one under the other.
        if (next.getBoundingClientRect().left >= line.getBoundingClientRect().right - 1) continue;
        const gap = next.getBoundingClientRect().top - line.getBoundingClientRect().bottom;
        pairs += 1;
        if (Math.abs(gap - 8) > 0.6) faults.push(`${name(line)} then ${name(next)}: ${gap.toFixed(1)} px apart`);
      }
      return { faults, heads: heads.length, labels: labels.length, pairs };
    },
    { scheme, subheads },
  );
}
