// Every search field's Enter key (#1506, game feedback 20 Dec 2026): a search shows its results under it as the words
// are typed, so Enter has nothing to send. On a tablet the keyboard then hid half the results and nothing put it away.
// Enter (the keyboard's Done key) now takes the cursor out of the field: the keyboard goes, the typed words and the
// results stay. It never submits a form or chooses a result.
import type { KeyboardEvent } from 'react';

/** Spread on a search field: `<input type="search" {...searchDone} … />`; the field has no `onKeyDown` of its own. */
export const searchDone = {
  enterKeyHint: 'done',
  onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    // A key that ends a word being composed (an accent, a Japanese keyboard) is not the person's Done. Safari marks that
    // Enter by its key code, 229, rather than by `isComposing`.
    if (event.key !== 'Enter' || event.nativeEvent.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    event.currentTarget.blur();
  },
} as const;
