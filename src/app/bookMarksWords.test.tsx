// @vitest-environment jsdom
// PF1 of spec pack-format-for-the-scene (#1558; "Every reader of what changes", its gm.text line): the marks on a
// place's book text (`id`, `aloud`, `tap`) change no printed word, and a `statLine` block reads as its words. Each
// reader of a place's book text is fed the same invented text twice, once marked and once plain (the stat line written
// as a paragraph of the same words), and must print the same words. The readers, found by
// `grep -rln "bookText\|bookFold" src`: placeFacts (readPlaceFacts), PlaceFacts (BookTextBody), bookFold (bookFoldOf)
// and GmPlacePage, which only joins those three (readPlaceFacts → bookFoldOf → BookTextBody), so its test is the chain
// drawn whole; and the rule-text reader (ruleText.ts). Every name is invented.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import { readRuleText, ruleTextParagraphs, ruleTextWords } from '../modules/library/ruleText.ts';
import type { BookDetail } from './BookDetail.tsx';
import { bookFoldOf } from './bookFold.ts';
import { BookTextBody } from './PlaceFacts.tsx';

afterEach(cleanup);

const STAT = "Bog lurker: armour 7, 2 hit dice, 1 bite, moves 30'";

const marked = {
  blocks: [
    { id: 'sl-arrive', aloud: true, p: 'Rain drums on a slate roof.' },
    { id: 'sl-straw', lead: 'Straw', text: 'Heaped in the corner.', tap: { hoard: 'Under the straw' } },
    { box: [{ p: 'Two bog lurkers wait under the straw.' }, { statLine: STAT, statBlockId: 'sl-bog-lurker' }], title: 'Danger', tap: { fight: ['sl-bog-lurker'] } },
    { id: 'sl-wren', box: [{ p: 'Wren the lantern warden.' }], tap: { npc: 'sl-npc-wren' } },
    { id: 'sl-pegs', list: ['A wet cloak', 'A coil of rope'] },
    { source: 'p. 4' },
  ],
};

const plain = {
  blocks: [
    { p: 'Rain drums on a slate roof.' },
    { lead: 'Straw', text: 'Heaped in the corner.' },
    { box: [{ p: 'Two bog lurkers wait under the straw.' }, { p: STAT }], title: 'Danger' },
    { box: [{ p: 'Wren the lantern warden.' }] },
    { list: ['A wet cloak', 'A coil of rope'] },
    { source: 'p. 4' },
  ],
};

const place = (text: unknown) => ({ id: 'sl-arrival', name: 'Arrival', gm: { text } });

describe('the rule-text reader', () => {
  // Purpose: the shared reader prints the same paragraphs with and without the marks, leaves nothing out of the marked
  // text, and reads the stat line as its words.
  it('prints the same words, and the stat line as its words', () => {
    const read = readRuleText(marked);
    expect(read.leftOut).toEqual([]);
    expect(ruleTextParagraphs(read.value)).toEqual(ruleTextParagraphs(readRuleText(plain).value));
    expect(ruleTextWords(read.value)).toContain(STAT);
  });
});

describe('placeFacts (readPlaceFacts)', () => {
  // Purpose: the place facts' book text has the same blocks and the same folded first line with and without the marks.
  it('gives the same book text', () => {
    expect(readPlaceFacts(place(marked)).text).toEqual(readPlaceFacts(place(plain)).text);
    expect(readPlaceFacts(place(marked)).text?.firstLine).toBe('Rain drums on a slate roof…');
  });
});

describe('bookFold (bookFoldOf)', () => {
  // Purpose: book mode's fold holds the same words with and without the marks.
  it('folds the same words', () => {
    const fold = (text: unknown) => bookFoldOf(readPlaceFacts(place(text)).text, null);
    expect(fold(marked)).toEqual(fold(plain));
  });
});

describe('PlaceFacts (BookTextBody) and GmPlacePage (the chain it draws)', () => {
  // Purpose: book mode on a place's card shows the same words with and without the marks, the stat line among them,
  // and no mark's own words (no id, no "aloud", no tap's target).
  it('draws the same words', () => {
    const drawn = (text: unknown) => {
      const fold = bookFoldOf<BookDetail>(readPlaceFacts(place(text)).text, null)!;
      const { container } = render(<BookTextBody fold={fold} />);
      const words = container.textContent;
      cleanup();
      return words;
    };
    const words = drawn(marked);
    expect(words).toBe(drawn(plain));
    expect(words).toContain(STAT);
    for (const mark of ['sl-arrive', 'sl-bog-lurker', 'sl-npc-wren', 'Under the straw', 'aloud']) expect(words).not.toContain(mark);
  });
});
