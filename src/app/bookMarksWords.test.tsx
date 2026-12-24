// @vitest-environment jsdom
// PF1 of spec pack-format-for-the-scene (#1558; "Every reader of what changes", its gm.text line): the marks on a
// place's book text (`id`, `aloud`, `tap`) change no printed word, and a `statLine` block reads as its words. Each
// reader of a place's book text is fed the same invented text twice, once marked and once plain (the stat line written
// as a paragraph of the same words), and must print the same words. The readers: placeFacts (readPlaceFacts); the GM's
// place card (#1671), which reads the text by `bookRowsOf` and `bookCardOf` and draws it by `BookRows`, so its test is
// that chain drawn whole; and the rule-text reader (ruleText.ts). Every name is invented.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { bookCardOf } from '../modules/expedition/bookCard.ts';
import { bookRowsOf } from '../modules/expedition/bookRows.ts';
import { readPlaceFacts } from '../modules/expedition/placeFacts.ts';
import { readRuleText, ruleTextParagraphs, ruleTextWords } from '../modules/library/ruleText.ts';
import { BookRows } from '../ui/BookRows.tsx';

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

describe("the GM's place card (the chain it draws)", () => {
  const nothing = () => undefined;

  // Purpose: the place's card shows the same words with and without the marks, the stat line among them, and no mark's
  // own words (no id, no "aloud", no tap's target).
  it('draws the same words', () => {
    const drawn = (text: unknown) => {
      const card = bookCardOf(bookRowsOf(place(text), []));
      const { container } = render(<BookRows card={card} tableEntry={() => null} eyes={null} onTap={nothing} onCreature={nothing} />);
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
