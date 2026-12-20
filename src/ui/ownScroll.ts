// A move of the page that the app makes itself, not the person (a Rules group tapped open lands on its heading). The
// sliding top row (src/app/topRowAway.ts, #1461) listens for the mark and reads that move as no scroll, so it neither
// comes back over what the app just brought into view nor slides away.
export const OWN_SCROLL = 'grimoire:own-scroll';

/**
 * `el.scrollIntoView(options)`, marked as the app's own move of the page. The mark is sent once the page has moved (an
 * instant scroll moves it at once), so the row reads where the app put it; a scroll that ends anywhere else is a person's.
 */
export function scrollIntoViewOwn(el: Element | null | undefined, options: ScrollIntoViewOptions): void {
  if (!el?.scrollIntoView) return;
  el.scrollIntoView(options);
  window.dispatchEvent(new Event(OWN_SCROLL));
}
