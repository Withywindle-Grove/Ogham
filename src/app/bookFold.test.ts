// The book fold's own rule (bk-1, Francis 2026-12-20, replacing #1299's "only the words no piece says"): book mode
// holds the place's book text whole, word for word and block for block, whatever the pieces say, because it is the
// table's fallback when the app can't model something. All invented.
import { describe, expect, it } from 'vitest';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { bookFoldOf } from './bookFold.ts';

const p = (text: string, lead = ''): RuleBlock => ({ kind: 'p', lead, text });

describe('the book fold keeps the book whole', () => {
  // Purpose: a paragraph, a lead-in, a list, a boxed aside, a table and the source all stay, in the book's order and as
  // written, the same blocks the pack gives.
  it('keeps every block as written, in order', () => {
    const blocks: RuleBlock[] = [
      p('Old Harl, mending a net.', 'Figure'),
      { kind: 'h', text: 'What she says' },
      { kind: 'list', items: ['Wants: The eel dead.', 'Fears: The bar at low tide.'] },
      { kind: 'box', title: 'The eel', blocks: [p('Said of the eel.')] },
      { kind: 'table', title: 'What the tide left', columns: ['d6', ''], rows: [['1', 'A boot']] },
      { kind: 'source', text: 'p. 4' },
    ];
    const text = { blocks, firstLine: 'Old Harl, mending a net.' };
    expect(bookFoldOf(text, null)).toEqual({ words: text, statLines: [], items: [] });
  });

  // Purpose: no book text and no rows give no fold, so no book button.
  it('gives no fold with nothing to show', () => {
    expect(bookFoldOf(null, null)).toBeNull();
  });
});
