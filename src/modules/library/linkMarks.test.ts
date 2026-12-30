// A pack's link marks (pf-5, dec-pack-formats-2026-11-11): never shown raw. Invented text only.
import { describe, expect, it } from 'vitest';
import { OLD_TOM, TEXT_CASES } from '../../testing/textMarkCases.ts';
import { linkParts, linksIn, plainLinks, textRuns, withoutBrokenMarks } from './linkMarks.ts';

describe('link marks', () => {
  // Purpose: a mark reads as its label wherever a link isn't a tap; text without marks is untouched.
  it('shows a mark as its label', () => {
    expect(plainLinks('Ruled by [[npc:halewyn|Warden Halewyn]], for the [[place:wardens-hall|Heron Wardens]].')).toBe('Ruled by Warden Halewyn, for the Heron Wardens.');
    expect(plainLinks('No marks here: p. 64.')).toBe('No marks here: p. 64.');
  });

  // Purpose: a mark with no label shows its id as words, never the brackets or the kind.
  it("shows a mark without a label as its id's words", () => {
    expect(plainLinks('See [[table:quay-rumours]].')).toBe('See quay rumours.');
  });

  // Purpose: each link is read whole (kind, pack, id, label), another pack's id kept apart from the id.
  it('reads each link', () => {
    expect(linksIn('[[table:quay-rumours|Rumours]] and [[statBlock:reed-port:heron-warden|Heron warden]]')).toEqual([
      { kind: 'table', packId: '', id: 'quay-rumours', label: 'Rumours' },
      { kind: 'statBlock', packId: 'reed-port', id: 'heron-warden', label: 'Heron warden' },
    ]);
    expect(linkParts('a [[place:x|X]] b').map((p) => p.text)).toEqual(['a ', 'X', ' b']);
  });

  // Purpose: a half-written mark isn't a link; it stays as written rather than vanishing.
  it('leaves a broken mark as written', () => {
    expect(plainLinks('Broken [[table:x|y and more')).toBe('Broken [[table:x|y and more');
  });
});

/** The runs in short: the words, the style, and the id of the link. */
const short = (value: string) => textRuns(value).map((run) => [run.text, run.style, run.link?.id ?? null]);

describe("the book's bold, italic and underlined words (#2365)", () => {
  // Purpose: each letter alone, each pair and all three give their words that style, and the text beside a mark, its
  // spaces included, keeps none.
  it('gives each run its style', () => {
    for (const style of ['b', 'i', 'u', 'bi', 'bu', 'iu', 'biu']) {
      expect(short(`The [[mark:${style}|Low hall]] (deep water).`)).toEqual([
        ['The ', '', null],
        ['Low hall', style, null],
        [' (deep water).', '', null],
      ]);
    }
    expect(short('[[mark:b|Low hall]] [[mark:u|benches]]')).toEqual([
      ['Low hall', 'b', null],
      [' ', '', null],
      ['benches', 'u', null],
    ]);
  });

  // Purpose: a link in a mark is a link with the mark's style, with a label or without one, and words beside it in the
  // mark keep the style too; a link outside a mark has no style.
  it('reads a link inside a mark', () => {
    expect(textRuns('[[mark:bu|[[npc:fen-pack:hamo|old man]]]]')).toEqual([{ text: 'old man', style: 'bu', link: { kind: 'npc', packId: 'fen-pack', id: 'hamo', label: 'old man' } }]);
    expect(short('Ask [[mark:i|the [[npc:old-hamo]] here]] or [[npc:mog|Mog]].')).toEqual([
      ['Ask ', '', null],
      ['the ', 'i', null],
      ['old hamo', 'i', 'old-hamo'],
      [' here', 'i', null],
      [' or ', '', null],
      ['Mog', '', 'mog'],
      ['.', '', null],
    ]);
  });

  // Purpose: a mark is no kind of link, so the readers of links alone pass it by: a text that begins with a marked word
  // begins with no link, and one that begins with a marked link does.
  it('is no link to a reader of links', () => {
    expect(linkParts('The [[mark:b|Low]] hall')).toEqual([{ text: 'The Low hall', link: null }]);
    expect(linkParts('[[mark:b|Low hall]] by [[place:weir|the weir]]')[0]!.link).toBeNull();
    expect(linkParts('[[mark:bu|[[npc:hamo|Hamo]]]] sits')[0]!.link?.id).toBe('hamo');
    expect(linksIn('[[mark:b|Low hall]], [[mark:b|[[place:weir|the weir]]]]').map((link) => link.kind)).toEqual(['place']);
  });

  // Purpose: where a text is plain words, a mark is its words, with the spaces as the book has them.
  it('reads as its words in plain text', () => {
    expect(plainLinks('[[mark:b|Hush:]] he sings to [[mark:iu|the [[npc:hamo|old man]]]].')).toBe('Hush: he sings to the old man.');
  });

  // Purpose: a mark in a wrong form still gives its words and never its signs, with no style for letters that are not
  // b, i and u once each in that order; one that never closes stays as written, and the marks after it are read.
  it('reads a wrong mark as its words', () => {
    for (const letters of ['x', 'bx', 'ub', 'bb', 'B']) expect(short(`[[mark:${letters}|Low hall]]`)).toEqual([['Low hall', '', null]]);
    expect(short('[[mark:b|Low [[mark:i|wet]] hall]]')).toEqual([['Low wet hall', 'b', null]]);
    expect(short('[[npc:hamo|the [[mark:b|old]] man]]')).toEqual([['the old man', '', 'hamo']]);
    expect(short('[[mark:b|Low hall and [[mark:i|benches]]')).toEqual([
      ['[[mark:b|Low hall and ', '', null],
      ['benches', 'i', null],
    ]);
    expect(textRuns('[[mark:b|]]')).toEqual([]);
  });
});

describe('a text without the marks that its pack wrote wrong', () => {
  // Purpose: the app cuts a broken mark as the database does for a player, so the GM's print and the player's have the
  // same words, and no id is left (the cases are the database's own).
  it.each(TEXT_CASES)('has the words that a player reads: $says', ({ text, read }) => {
    const said = plainLinks(withoutBrokenMarks(text));
    expect(said).toBe(plainLinks(read));
    expect(said).not.toContain(OLD_TOM);
  });

  // Purpose: a text whose marks are all whole keeps them, its bold words and links too.
  it('leaves whole marks alone', () => {
    const text = '[[mark:b|Low hall]] by [[npc:hamo|Hamo]]';
    expect(withoutBrokenMarks(text)).toBe(text);
  });
});
