// The book fold's own rule (#1299, mending fx3-10; page 77, 77-H1): which of the book's blocks no piece on the card says.
//   1. "Says" means the words stand whole in a piece: never inside a longer word ("armed" in "unarmed").
//   2. A lead-in paragraph of three words or fewer is judged with its lead-in ("Fears: Fire."), or said when a piece with
//      no lead-in holds its words whole; a longer one by its words.
//   3. A said paragraph right before a kept list labels it with its first sentence, so whose "Wants" they are still shows.
//   4. Sub-headings stay only over a kept block, all of them in order; a heading heads what follows it up to the next
//      heading; a source stays in place only after kept words.
//   5. A boxed aside keeps the blocks inside it that stay; a table stays.
// All invented.
import { describe, expect, it } from 'vitest';
import type { RuleBlock } from '../modules/expedition/placeRules.ts';
import { blocksNoPieceSays, bookFoldOf } from './bookFold.ts';

const p = (text: string, lead = ''): RuleBlock => ({ kind: 'p', lead, text });

describe('1. words stand whole', () => {
  // Purpose: "Armed." is not said by a piece that reads "unarmed.", and "Ten men." not by "fifteen men."; the same
  // words standing whole are said.
  it('never counts words inside a longer word as said', () => {
    expect(blocksNoPieceSays([p('Armed.'), p('Ten men.')], [{ text: 'The guard is unarmed. Fifteen men.' }])).toEqual([p('Armed.'), p('Ten men.')]);
    expect(blocksNoPieceSays([p('Armed.'), p('Ten men.')], [{ text: 'The guard is armed. Ten men.' }])).toEqual([]);
  });

  // Purpose: an accent written as its own mark (e + U+0301) counts as part of the word, so "cafe" is not said by "café".
  it('counts a written-apart accent as part of the word', () => {
    expect(blocksNoPieceSays([p('Cafe')], [{ text: 'The café by the bar.' }])).toEqual([p('Cafe')]);
  });
});

describe('2. a short lead-in paragraph is judged with its lead-in', () => {
  // Purpose: "Fears: Fire." stays when a piece only ends "…a fire."; it goes when a piece says "Fears: Fire."; a longer
  // lead-in paragraph is said by its words alone, as a person's piece holds her description without the book's "Figure".
  it('judges three words or fewer with the lead-in, more without it', () => {
    const fears = p('Fire.', 'Fears');
    expect(blocksNoPieceSays([fears], [{ text: 'The hearth holds a fire.' }])).toEqual([fears]);
    expect(blocksNoPieceSays([fears], [{ lead: 'Fears', text: 'Fire.' }])).toEqual([]);
    expect(blocksNoPieceSays([p('Old Harl, mending a net by the hull.', 'Figure')], [{ text: 'Old Harl, mending a net by the hull.' }])).toEqual([]);
  });

  // Purpose: the edge: three words are judged with the lead-in ("Door: Shut, barred, rotten." stays beside a piece that
  // ends "…shut, barred, rotten."), four words without it ("Door: Shut, barred, rotten, swollen." goes).
  it('puts the edge between three words and four', () => {
    const three = p('Shut, barred, rotten.', 'Door');
    const four = p('Shut, barred, rotten, swollen.', 'Door');
    const pieces = [{ text: 'The door is shut, barred, rotten. The cellar door is shut, barred, rotten, swollen.' }];
    expect(blocksNoPieceSays([three, four], pieces)).toEqual([three]);
  });

  // Purpose: a short lead-in paragraph whose words are a piece's whole words, with no lead-in on the piece, is said, so
  // it never comes back a second time.
  it("counts a short lead-in paragraph said when a piece holds its words whole", () => {
    expect(blocksNoPieceSays([p('Cold and wet.', 'Fireplace')], [{ text: 'Cold and wet.' }])).toEqual([]);
  });

  // Purpose: a piece with a lead-in of its own ("Door: Locked.") does not say another short lead-in paragraph with the
  // same words ("Chest: Locked."): only a piece with no lead-in holds the words whole.
  it('never lets a piece with its own lead-in hold a short paragraph whole', () => {
    expect(blocksNoPieceSays([p('Locked.', 'Chest')], [{ lead: 'Door', text: 'Locked.' }])).toEqual([p('Locked.', 'Chest')]);
  });
});

describe('3. a list keeps whose lines they are', () => {
  // Purpose: two people on one card, each a said paragraph then a list no piece says: each list gets its person's first
  // sentence as a sub-heading, so the two lists are never unlabelled.
  it('labels each kept list with the said paragraph before it', () => {
    const blocks: RuleBlock[] = [
      p('Old Harl, a ferryman. Grey, slow, watchful.', 'Man'),
      { kind: 'list', items: ['Wants: The eel dead.'] },
      p('Mother Sedge, a healer. Tall, salt-stiff coat.', 'Woman'),
      { kind: 'list', items: ['Fears: The bar at low tide.'] },
    ];
    const pieces = [{ text: 'Old Harl, a ferryman. Grey, slow, watchful.' }, { text: 'Mother Sedge, a healer. Tall, salt-stiff coat.' }];
    expect(blocksNoPieceSays(blocks, pieces)).toEqual([
      { kind: 'h', text: 'Old Harl, a ferryman.' },
      { kind: 'list', items: ['Wants: The eel dead.'] },
      { kind: 'h', text: 'Mother Sedge, a healer.' },
      { kind: 'list', items: ['Fears: The bar at low tide.'] },
    ]);
  });
});

describe('4. headings and sources', () => {
  // Purpose: a heading over a sub-heading both stay over the kept block under them; a section dropped whole loses its
  // heading and its source; a kept section keeps its source where the book puts it, before the next section's words.
  it('keeps every heading over a kept block and a source in place only after kept words', () => {
    const blocks: RuleBlock[] = [
      { kind: 'h', text: 'The bar' },
      p('Said words of the bar.'),
      { kind: 'source', text: 'p. 3' },
      { kind: 'h', text: 'Below' },
      { kind: 'h', text: 'The hold' },
      p('Unsaid words of the hold.'),
      { kind: 'source', text: 'p. 4' },
      { kind: 'h', text: 'The mast' },
      p('Unsaid words of the mast.'),
    ];
    expect(blocksNoPieceSays(blocks, [{ text: 'Said words of the bar.' }])).toEqual([
      { kind: 'h', text: 'Below' },
      { kind: 'h', text: 'The hold' },
      p('Unsaid words of the hold.'),
      { kind: 'source', text: 'p. 4' },
      { kind: 'h', text: 'The mast' },
      p('Unsaid words of the mast.'),
    ]);
  });

  // Purpose: with no source between, a heading whose own section is all said goes; the next heading heads the kept list.
  it('drops a heading over said words when the next heading starts, with no source between', () => {
    const blocks: RuleBlock[] = [{ kind: 'h', text: 'The bar' }, p('Said words of the bar.'), { kind: 'h', text: 'The hold' }, { kind: 'list', items: ['Unsaid line.'] }];
    expect(blocksNoPieceSays(blocks, [{ text: 'Said words of the bar.' }])).toEqual([
      { kind: 'h', text: 'The hold' },
      { kind: 'list', items: ['Unsaid line.'] },
    ]);
  });
});

describe('5. boxes and tables', () => {
  // Purpose: a box keeps only its unsaid blocks, and goes when none is left; a table stays, as no piece holds one.
  it('filters inside a box and keeps a table', () => {
    const table: RuleBlock = { kind: 'table', title: 'What the tide left', columns: ['d6', ''], rows: [['1', 'A boot']] };
    const box: RuleBlock = { kind: 'box', title: 'The eel', blocks: [p('Said of the eel.'), p('Unsaid of the eel.')] };
    expect(blocksNoPieceSays([box, table], [{ text: 'Said of the eel.' }])).toEqual([{ kind: 'box', title: 'The eel', blocks: [p('Unsaid of the eel.')] }, table]);
    expect(blocksNoPieceSays([box], [{ text: 'Said of the eel. Unsaid of the eel.' }])).toEqual([]);
  });

  // Purpose: through `bookFoldOf`, a place whose pieces say every word and with no rows draws no fold.
  it('draws no fold when the pieces say it all', () => {
    expect(bookFoldOf([{ text: 'Said of the eel.' }], { blocks: [p('Said of the eel.')], firstLine: 'Said of the eel.' }, null)).toBeNull();
  });
});
