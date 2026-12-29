// What a part that fits its words to its room needs to know: when a webfont may have changed the words' widths, and
// whether it did. Used by the row of choices (ButtonRow) and by a pop-up's foot and head (Dialog).

/**
 * Calls `loaded` once the webfonts are in, now and after each later load. WebKit fires `loading` on document.fonts but
 * never `loadingdone` (as in useTileColumns), and it can tell of a load that changes no word: ask `wordWidths` before a
 * measure that writes to the page, as each one lays the whole page out again. Returns its clean-up.
 */
export function onFonts(loaded: () => void): () => void {
  const fonts = typeof document !== 'undefined' && 'fonts' in document ? document.fonts : null;
  const wait = () => void fonts?.ready.then(loaded);
  wait();
  fonts?.addEventListener('loading', wait);
  return () => fonts?.removeEventListener('loading', wait);
}

/** How wide the words of each part are drawn, as one text to compare. It only reads, so many parts share one layout. */
export function wordWidths(parts: Iterable<Element>): string {
  const words = document.createRange();
  return [...parts]
    .map((part) => {
      words.selectNodeContents(part);
      return words.getBoundingClientRect?.().width;
    })
    .join(' ');
}
