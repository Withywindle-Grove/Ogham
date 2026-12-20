// A move of the page that the app makes itself, not the person (a Rules group tapped open lands on its heading). The
// sliding top row (src/app/topRowAway.ts, #1461) listens for the mark and reads that move as no scroll, so it neither
// comes back over what the app just brought into view nor slides away.
export const OWN_SCROLL = 'grimoire:own-scroll';

/** `el.scrollIntoView(options)`, marked as the app's own move of the page. */
export function scrollIntoViewOwn(el: Element | undefined, options: ScrollIntoViewOptions): void {
  if (!el?.scrollIntoView) return;
  window.dispatchEvent(new Event(OWN_SCROLL));
  el.scrollIntoView(options);
}
